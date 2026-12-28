const crypto = require("crypto");
const { Resend } = require("resend");
const { getAdmin, getDb, emailHash, otpHash, json, sameOrigin } = require("../../_lib/auth");

function escapeHtml(value) {
  return String(value || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { error: "Method not allowed." });
  if (!sameOrigin(req)) return json(res, 403, { error: "Request origin not allowed." });
  try {
    if (!process.env.RESEND_API_KEY) return json(res, 503, { error: "Email delivery is not configured yet." });
    const body = req.body || {};
    const mode = body.mode === "login" ? "login" : "signup";
    const email = String(body.email || "").trim().toLowerCase();
    const name = String(body.name || "").trim().slice(0, 100);
    const phone = String(body.phone || "").trim().slice(0, 30);
    if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) return json(res, 400, { error: "Enter a valid email address." });
    if (mode === "signup" && (!name || phone.replace(/\\D/g, "").length < 10)) {
      return json(res, 400, { error: "Enter your full name and a valid phone number." });
    }

    const adminSdk = getAdmin();
    const auth = adminSdk.auth();
    let existingUser = null;
    try { existingUser = await auth.getUserByEmail(email); } catch (e) { if (e.code !== "auth/user-not-found") throw e; }
    if (mode === "signup" && existingUser) return json(res, 409, { error: "An account with this email already exists. Sign in instead." });
    if (mode === "login" && !existingUser) return json(res, 404, { error: "No account was found for this email. Create an account first." });

    const db = getDb();
    const now = Date.now();
    const emailKey = emailHash(email);
    const challengeId = crypto.randomUUID();
    const code = String(crypto.randomInt(100000, 1000000));
    const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "unknown").split(",")[0].trim();
    const ipKey = crypto.createHash("sha256").update(ip).digest("hex");
    const challengeRef = db.collection("authOtpChallenges").doc(emailKey);
    const emailRateRef = db.collection("authRateLimits").doc("email_" + emailKey);
    const ipRateRef = db.collection("authRateLimits").doc("ip_" + ipKey);

    let rateError = null;
    await db.runTransaction(async (tx) => {
      const [challengeSnap, emailRateSnap, ipRateSnap] = await Promise.all([
        tx.get(challengeRef), tx.get(emailRateRef), tx.get(ipRateRef)
      ]);
      const challenge = challengeSnap.exists ? challengeSnap.data() : {};
      if (challenge.resendAfter && challenge.resendAfter > now) {
        rateError = { status: 429, error: "Please wait before requesting another code.", retryAfter: Math.ceil((challenge.resendAfter - now) / 1000) };
        return;
      }
      const emailRate = emailRateSnap.exists ? emailRateSnap.data() : {};
      const ipRate = ipRateSnap.exists ? ipRateSnap.data() : {};
      const emailCount = emailRate.windowStart > now - 3600000 ? (emailRate.count || 0) : 0;
      const ipCount = ipRate.windowStart > now - 3600000 ? (ipRate.count || 0) : 0;
      if (emailCount >= 5 || ipCount >= 10) {
        rateError = { status: 429, error: "Too many code requests. Try again later." };
        return;
      }
      tx.set(emailRateRef, { windowStart: emailCount ? emailRate.windowStart : now, count: emailCount + 1, updatedAt: now });
      tx.set(ipRateRef, { windowStart: ipCount ? ipRate.windowStart : now, count: ipCount + 1, updatedAt: now });
      tx.set(challengeRef, {
        challengeId, email, mode, otpHash: otpHash(email, challengeId, code),
        expiresAt: now + 10 * 60 * 1000, resendAfter: now + 60 * 1000,
        attempts: 0, consumedAt: null, createdAt: now,
        name: mode === "signup" ? name : null,
        phone: mode === "signup" ? phone : null
      });
    });
    if (rateError) return json(res, rateError.status, rateError);

    const resend = new Resend(process.env.RESEND_API_KEY);
    const firstName = name ? escapeHtml(name.split(/\\s+/)[0]) : "there";
    const result = await resend.emails.send({
      from: process.env.RESEND_FROM_EMAIL || "S&I Collection <otp@paxora.icu>",
      to: [email],
      subject: "Your S&I Collection sign-in code",
      text: "Your S&I Collection verification code is " + code + ". It expires in 10 minutes. If you did not request this code, you can ignore this email.",
      html: '<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:28px;color:#171717"><p style="font-size:13px;letter-spacing:2px;font-weight:700">S&I COLLECTION</p><h1 style="font-size:25px">Your sign-in code</h1><p>Hello ' + firstName + ', use this one-time code to continue:</p><div style="font-size:34px;font-weight:700;letter-spacing:10px;padding:20px 0">' + code + '</div><p>This code expires in 10 minutes. Do not share it with anyone.</p><p style="color:#777;font-size:12px">If you did not request this code, you can safely ignore this email.</p><p style="font-size:12px">Built by Paxora</p></div>'
    });
    if (result.error) {
      const snap = await challengeRef.get();
      if (snap.exists && snap.data().challengeId === challengeId) await challengeRef.delete();
      return json(res, 502, { error: "We could not send your code. Please try again shortly." });
    }
    return json(res, 200, { ok: true, challengeId, expiresIn: 600, resendAfter: 60, destination: email });
  } catch (error) {
    console.error("send-otp error:", error?.message || error);
    return json(res, 500, { error: "Unable to send a sign-in code right now." });
  }
};
