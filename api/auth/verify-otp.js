const { getAdmin, getDb, emailHash, otpHash, safeEqual, json, sameOrigin } = require("../../_lib/auth");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { error: "Method not allowed." });
  if (!sameOrigin(req)) return json(res, 403, { error: "Request origin not allowed." });
  try {
    const body = req.body || {};
    const email = String(body.email || "").trim().toLowerCase();
    const code = String(body.code || "").replace(/\D/g, "");
    const challengeId = String(body.challengeId || "");
    const mode = body.mode === "login" ? "login" : "signup";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{6}$/.test(code) || !challengeId) {
      return json(res, 400, { error: "Enter the six-digit code sent to your email." });
    }

    const db = getDb();
    const ref = db.collection("authOtpChallenges").doc(emailHash(email));
    const now = Date.now();
    let outcome = "invalid";
    let verifiedChallenge = null;
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) { outcome = "expired"; return; }
      const data = snap.data();
      if (data.challengeId !== challengeId || data.email !== email || data.mode !== mode || data.consumedAt) {
        outcome = "expired"; return;
      }
      if (data.expiresAt <= now) { outcome = "expired"; tx.delete(ref); return; }
      if ((data.attempts || 0) >= 5) { outcome = "locked"; return; }
      const candidate = otpHash(email, challengeId, code);
      if (!safeEqual(candidate, data.otpHash)) {
        outcome = "invalid";
        tx.update(ref, { attempts: (data.attempts || 0) + 1 });
        return;
      }
      outcome = "ok";
      verifiedChallenge = { name: data.name || "", phone: data.phone || "" };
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
    const auth = adminSdk.auth();
    let user;
    if (mode === "signup") {
      const data = verifiedChallenge || {};
      try {
        user = await auth.createUser({
          email, emailVerified: true,
          displayName: String(data.name || "").trim().slice(0, 100),
          disabled: false
        });
      } catch (e) {
        if (e.code === "auth/email-already-exists") return json(res, 409, { error: "An account with this email already exists. Sign in instead." });
        throw e;
      }
      const activityWrite = db.collection("users").doc(user.uid).collection("activities").add({
        type: "account_created", title: "Account created", detail: "Your S&I Collection account is ready.",
        createdAt: adminSdk.firestore.FieldValue.serverTimestamp()
      });
      const profileWrite = db.collection("users").doc(user.uid).set({
        uid: user.uid, email, name: user.displayName || "",
        phone: String(data.phone || "").trim().slice(0, 30),
        createdAt: adminSdk.firestore.FieldValue.serverTimestamp(),
        updatedAt: adminSdk.firestore.FieldValue.serverTimestamp()
      }, { merge: true });
      const tokenPromise = auth.createCustomToken(user.uid);
      const [customToken] = await Promise.all([tokenPromise, profileWrite, activityWrite]);
      return json(res, 200, {
        ok: true, customToken,
        user: { uid: user.uid, email: user.email, name: user.displayName || "" }
      });
    } else {
      user = await auth.getUserByEmail(email);
      if (!user.emailVerified) user = await auth.updateUser(user.uid, { emailVerified: true });
      const activityWrite = db.collection("users").doc(user.uid).collection("activities").add({
        type: "sign_in", title: "Signed in", detail: "You signed in to your account.",
        createdAt: adminSdk.firestore.FieldValue.serverTimestamp()
      });
      const profileWrite = db.collection("users").doc(user.uid).set({
        uid: user.uid, email, lastLoginAt: adminSdk.firestore.FieldValue.serverTimestamp()
      }, { merge: true });
      const tokenPromise = auth.createCustomToken(user.uid);
      const [customToken] = await Promise.all([tokenPromise, profileWrite, activityWrite]);
      return json(res, 200, {
        ok: true, customToken,
        user: { uid: user.uid, email: user.email, name: user.displayName || "" }
      });
    }
  } catch (error) {
    console.error("verify-otp error:", error?.message || error);
    return json(res, 500, { error: "We could not verify your code. Please request a new one and try again." });
  }
};
