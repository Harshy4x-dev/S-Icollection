const crypto = require("crypto");
const { Resend } = require("resend");
const { getAdmin, getDb, emailHash, otpHash, json, sameOrigin } = require("../../_lib/auth");

const esc = (v) => String(v || "").replace(/[&<>"']/g, (c) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));

function verificationEmail(name, code, expiryMinutes) {
  const safeName = esc(name || "there");
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<title>Your S&amp;I one-time code</title>
<style>
@import url('https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@1&family=Manrope:wght@300;400;600;700&display=swap');
body{margin:0;padding:0;background:#ffffff;}
@media (max-width:480px){.pad{padding-left:24px!important;padding-right:24px!important;}.title{font-size:52px!important;}.code{font-size:34px!important;letter-spacing:8px!important;}}
</style>
</head>
<body style="margin:0;padding:0;background:#ffffff;font-family:Manrope,Helvetica,Arial,sans-serif;color:#111111;">
<div style="display:none;max-height:0;overflow:hidden;">Your S&amp;I code is ${code}. It expires in ${expiryMinutes} minutes.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="padding:20px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
<tr><td style="background:#ffffff;border:1px solid #eeeeee;border-radius:48px;padding:16px 24px;box-shadow:0 10px 30px rgba(0,0,0,0.06);"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td><span style="display:inline-block;width:24px;height:24px;border:4px solid #111111;border-radius:50%;vertical-align:middle;"></span><span style="display:inline-block;width:24px;height:24px;border:4px solid #EBD923;border-radius:50%;margin-left:-14px;vertical-align:middle;"></span></td><td style="padding-left:14px;font-size:19px;font-weight:700;">S&amp;I</td></tr></table></td></tr>
<tr><td height="14" style="font-size:0;line-height:0;">&nbsp;</td></tr>
<tr><td class="pad" bgcolor="#FAEE7A" style="border-radius:44px 44px 0 0;background-color:#FAEE7A;background-image:radial-gradient(circle at 55% 45%,#F6E840 0%,#FAF087 55%,#FCF6B4 100%);padding:48px 40px 8px;"><h1 class="title" style="margin:0;font-size:68px;line-height:1;font-weight:300;letter-spacing:-2px;">Almost<br>yours, <span style="font-family:'Instrument Serif',Georgia,serif;font-style:italic;font-weight:400;">lovely.</span></h1><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td valign="bottom" style="padding-top:20px;"><div style="width:84px;height:84px;border-radius:50%;background-color:#F8EC52;background-image:radial-gradient(circle at 32% 28%,#ffffff 0%,#FFF987 16%,#F9EE4C 60%,#EEDF45 100%);box-shadow:0 18px 30px rgba(150,135,0,0.18);"></div></td><td valign="top" align="right" style="padding-top:12px;"><div style="display:inline-block;width:36px;height:36px;border-radius:50%;vertical-align:top;background-color:#F4E75A;background-image:radial-gradient(circle at 32% 28%,#ffffff 0%,#FBF38C 25%,#EDDF45 100%);"></div><div style="display:inline-block;width:150px;height:150px;border-radius:50%;margin-left:-6px;margin-top:14px;background-color:#FFF64A;background-image:radial-gradient(circle at 32% 28%,#ffffff 0%,#FFFB70 20%,#FFF64A 60%,#EFE157 100%);box-shadow:0 24px 40px rgba(150,135,0,0.18);"></div></td></tr></table></td></tr>
<tr><td bgcolor="#FCF6B4" style="background:#FCF6B4;border-radius:0 0 44px 44px;padding:20px 16px 16px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="pad" align="center" style="background:#FFFCDA;border:2px solid #ffffff;border-radius:36px;padding:32px 32px;"><p style="margin:0 0 20px;font-size:17px;line-height:1.55;">Hi ${safeName}, use this one-time code to verify your email. Never share it with anyone.</p><div class="code" style="font-size:42px;font-weight:600;letter-spacing:12px;padding-left:12px;margin:0 0 24px;">${code}</div><p style="margin:22px 0 0;font-size:13px;line-height:1.6;color:#55512a;">This code expires in ${expiryMinutes} minutes.<br>If you didn’t request this code, you can ignore this email.</p></td></tr></table></td></tr>
<tr><td class="pad" align="center" style="padding:28px 32px 8px;font-size:12px;line-height:1.7;color:#666666;"><p style="margin:0 0 10px;font-size:22px;color:#111111;font-weight:300;">Less, but <span style="font-family:'Instrument Serif',Georgia,serif;font-style:italic;">lovely.</span></p><p style="margin:0;font-size:11px">Built by Paxora</p></td></tr>
</table></td></tr></table></body></html>`;
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { error: "Method not allowed." });
  if (!sameOrigin(req)) return json(res, 403, { error: "Request origin not allowed." });
  try {
    if (!process.env.RESEND_API_KEY) return json(res, 503, { error: "Email delivery is not configured." });
    const body = req.body || {};
    const name = String(body.name || "").trim().slice(0, 100);
    const phone = String(body.phone || "").trim().slice(0, 30);
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    if (!name || phone.replace(/\D/g, "").length < 10 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json(res, 400, { error: "Enter your name, a valid email and phone number." });
    if (password.length < 8 || password.length > 128) return json(res, 400, { error: "Use a password with at least 8 characters." });

    // Validate server dependencies before creating any Firebase account.
    if (!process.env.OTP_HASH_SECRET || process.env.OTP_HASH_SECRET.length < 32) {
      return json(res, 503, { error: "Email verification is temporarily unavailable. Please try again later." });
    }
    const adminSdk = getAdmin();
    const auth = adminSdk.auth();
    const db = getDb();
    const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "AIzaSyCi2r6tA8wQQBOHq1fj3Mr25fRl5KxksHc";
    let localId = "";
    let isExistingUnverified = false;

    const created = await fetch("https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=" + encodeURIComponent(apiKey), {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, returnSecureToken: false })
    });
    const result = await created.json();
    if (created.ok && result.localId) {
      localId = result.localId;
    } else if ((result.error?.message || "").includes("EMAIL_EXISTS")) {
      // Recover accounts created during an interrupted earlier signup attempt.
      const signedIn = await fetch("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=" + encodeURIComponent(apiKey), {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, returnSecureToken: true })
      });
      const signInResult = await signedIn.json();
      if (!signedIn.ok || !signInResult.localId) {
        return json(res, 409, { error: "An account with this email already exists. Sign in instead." });
      }
      localId = signInResult.localId;
      const existingUser = await auth.getUser(localId);
      if (existingUser.emailVerified) {
        return json(res, 409, { error: "This email is already registered. Please log in." });
      }
      isExistingUnverified = true;
    } else {
      return json(res, 400, { error: "We could not create your account. Check your details and try again." });
    }

    const user = await auth.updateUser(localId, { displayName: name, emailVerified: false });
    const now = Date.now();
    const challengeId = crypto.randomUUID();
    const code = String(crypto.randomInt(100000, 1000000));
    const emailKey = emailHash(email);
    const challengeRef = db.collection("authOtpChallenges").doc("verify_" + emailKey);
    await challengeRef.set({
      challengeId, email, mode: "email_verification",
      otpHash: otpHash(email, challengeId, code),
      expiresAt: now + 10 * 60 * 1000, attempts: 0, consumedAt: null,
      createdAt: now, uid: user.uid, name, phone
    });

    const resend = new Resend(process.env.RESEND_API_KEY);
    let sent;
    try {
      sent = await resend.emails.send({
        from: process.env.RESEND_FROM_EMAIL || "S&I Collection <otp@paxora.icu>",
        to: [email], subject: "Your S&I one-time code",
        text: "Hi " + name + ", your S&I verification code is " + code + ". It expires in 10 minutes. Never share it with anyone. Built by Paxora.",
        html: verificationEmail(name, code, 10)
      });
    } catch (sendError) {
      console.error("signup email delivery error:", sendError?.message || sendError);
      await challengeRef.delete().catch(() => {});
      if (!isExistingUnverified) await auth.deleteUser(user.uid).catch(() => {});
      return json(res, 502, { error: "We could not send your verification code. Please try again." });
    }
    if (sent.error) {
      console.error("signup email delivery error:", sent.error.message || sent.error);
      await challengeRef.delete().catch(() => {});
      if (!isExistingUnverified) await auth.deleteUser(user.uid).catch(() => {});
      return json(res, 502, { error: "We could not send your verification code. Please try again." });
    }
    await db.collection("users").doc(user.uid).set({
      uid: user.uid, email, name, phone, emailVerified: false,
      createdAt: adminSdk.firestore.FieldValue.serverTimestamp(),
      updatedAt: adminSdk.firestore.FieldValue.serverTimestamp()
    }, { merge: true });
    const customToken = await auth.createCustomToken(user.uid);
    return json(res, 201, { ok: true, challengeId, customToken, expiresIn: 600, message: "Your verification code is on its way." });
  } catch (error) {
    console.error("signup error:", error?.message || error);
    return json(res, 500, { error: "We could not create your account right now." });
  }
};

module.exports.verificationEmail = verificationEmail;
