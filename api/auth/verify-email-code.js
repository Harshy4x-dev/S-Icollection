const { getAdmin, getDb, emailHash, otpHash, safeEqual, json, sameOrigin, requireUser } = require("../../_lib/auth");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { error: "Method not allowed." });
  if (!sameOrigin(req)) return json(res, 403, { error: "Request origin not allowed." });
  try {
    const userToken = await requireUser(req);
    const email = String(userToken.email || "").trim().toLowerCase();
    const code = String(req.body?.code || "").replace(/\D/g, "");
    const challengeId = String(req.body?.challengeId || "");
    if (!email || !/^\d{6}$/.test(code) || !challengeId) return json(res, 400, { error: "Enter the six-digit code sent to your email." });

    const db = getDb();
    const ref = db.collection("authOtpChallenges").doc("verify_" + emailHash(email));
    const now = Date.now();
    let outcome = "invalid";
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) { outcome = "expired"; return; }
      const data = snap.data();
      if (data.challengeId !== challengeId || data.email !== email || data.uid !== userToken.uid || data.mode !== "email_verification" || data.consumedAt) { outcome = "expired"; return; }
      if (data.expiresAt <= now) { outcome = "expired"; tx.delete(ref); return; }
      if ((data.attempts || 0) >= 5) { outcome = "locked"; return; }
      if (!safeEqual(otpHash(email, challengeId, code), data.otpHash)) {
        outcome = "invalid";
        tx.update(ref, { attempts: (data.attempts || 0) + 1 });
        return;
      }
      outcome = "ok";
      tx.update(ref, { consumedAt: now, otpHash: null, attempts: (data.attempts || 0) + 1 });
    });

    if (outcome !== "ok") {
      const messages = {
        expired: "This code has expired. Request a new one.",
        locked: "Too many incorrect attempts. Request a new code.",
        invalid: "That code is not correct. Please try again."
      };
      return json(res, outcome === "expired" ? 410 : 400, { error: messages[outcome] });
    }

    const adminSdk = getAdmin();
    await Promise.all([
      adminSdk.auth().updateUser(userToken.uid, { emailVerified: true }),
      db.collection("users").doc(userToken.uid).set({
        emailVerified: true,
        verifiedAt: adminSdk.firestore.FieldValue.serverTimestamp(),
        updatedAt: adminSdk.firestore.FieldValue.serverTimestamp()
      }, { merge: true }),
      db.collection("users").doc(userToken.uid).collection("activities").add({
        type: "email_verified", title: "Email verified", detail: "Your email address has been verified.",
        createdAt: adminSdk.firestore.FieldValue.serverTimestamp()
      })
    ]);
    const customToken = await adminSdk.auth().createCustomToken(userToken.uid);
    return json(res, 200, { ok: true, customToken, message: "Email verified. Your account is ready." });
  } catch (error) {
    console.error("verify-email-code error:", error?.message || error);
    return json(res, error.statusCode || 500, { error: error.statusCode === 401 ? "Sign in again to verify your email." : "We could not verify your email. Try again." });
  }
};
