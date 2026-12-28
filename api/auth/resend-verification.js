const crypto = require("crypto");
const { Resend } = require("resend");
const { getAdmin, getDb, emailHash, otpHash, json, sameOrigin, requireUser } = require("../../_lib/auth");
const { verificationEmail } = require("./signup");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { error: "Method not allowed." });
  if (!sameOrigin(req)) return json(res, 403, { error: "Request origin not allowed." });
  try {
    if (!process.env.RESEND_API_KEY) return json(res, 503, { error: "Email delivery is not configured." });
    if (!process.env.OTP_HASH_SECRET || process.env.OTP_HASH_SECRET.length < 32) {
      return json(res, 503, { error: "Email verification is temporarily unavailable." });
    }
    const decoded = await requireUser(req);
    const admin = getAdmin();
    const authUser = await admin.auth().getUser(decoded.uid);
    if (authUser.emailVerified) return json(res, 409, { error: "This email is already verified. You can sign in normally." });
    const email = String(authUser.email || "").trim().toLowerCase();
    if (!email) return json(res, 400, { error: "Your account does not have an email address." });
    const db = getDb();
    const profileRef = db.collection("users").doc(decoded.uid);
    const profileSnap = await profileRef.get();
    const profile = profileSnap.exists ? profileSnap.data() : {};
    const name = String(authUser.displayName || profile.name || "there").slice(0, 100);
    const ref = db.collection("authOtpChallenges").doc("verify_" + emailHash(email));
    const now = Date.now();
    const challengeId = crypto.randomUUID();
    const code = String(crypto.randomInt(100000, 1000000));
    let allowed = false;
    let waitSeconds = 0;
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const current = snap.exists ? snap.data() : {};
      if (current.uid && current.uid !== decoded.uid) return;
      const resendAt = Number(current.resendAt) || 0;
      if (resendAt > now) {
        waitSeconds = Math.ceil((resendAt - now) / 1000);
        return;
      }
      allowed = true;
      tx.set(ref, {
        challengeId, email, mode: "email_verification",
        otpHash: otpHash(email, challengeId, code),
        expiresAt: now + 10 * 60 * 1000, attempts: 0, consumedAt: null,
        createdAt: now, resendAt: now + 60 * 1000, uid: decoded.uid,
        name, phone: String(profile.phone || "").slice(0, 30)
      });
    });
    if (!allowed) {
      res.setHeader("Retry-After", String(waitSeconds));
      return json(res, 429, { error: "Please wait " + waitSeconds + " seconds before requesting another code.", retryAfter: waitSeconds });
    }
    const resend = new Resend(process.env.RESEND_API_KEY);
    let sent;
    try {
      sent = await resend.emails.send({
        from: process.env.RESEND_FROM_EMAIL || "S&I Collection <otp@paxora.icu>",
        to: [email], subject: "Your S&I one-time code",
        text: "Hi " + name + ", your S&I verification code is " + code + ". It expires in 10 minutes. Never share it with anyone. Built by Paxora.",
        html: verificationEmail(name, code, 10)
      });
    } catch (error) {
      console.error("resend verification email error:", error?.message || error);
      await ref.delete().catch(() => {});
      return json(res, 502, { error: "We could not send a new code. Please try again." });
    }
    if (sent.error) {
      console.error("resend verification email error:", sent.error.message || sent.error);
      await ref.delete().catch(() => {});
      return json(res, 502, { error: "We could not send a new code. Please try again." });
    }
    return json(res, 200, { ok: true, challengeId, expiresIn: 600, message: "A new verification code has been sent." });
  } catch (error) {
    console.error("resend verification error:", error?.message || error);
    return json(res, error.statusCode || 500, { error: error.statusCode === 401 ? "Sign in again to request a new code." : "We could not send a new code right now." });
  }
};
