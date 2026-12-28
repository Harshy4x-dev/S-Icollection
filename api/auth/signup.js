const { Resend } = require("resend");
const { getAdmin, getDb, json, sameOrigin } = require("../../_lib/auth");

const esc = (v) => String(v || "").replace(/[&<>"']/g, (c) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { error: "Method not allowed." });
  if (!sameOrigin(req)) return json(res, 403, { error: "Request origin not allowed." });
  try {
    if (!process.env.RESEND_API_KEY) return json(res, 503, { error: "Email verification is not configured." });
    const body = req.body || {};
    const name = String(body.name || "").trim().slice(0, 100);
    const phone = String(body.phone || "").trim().slice(0, 30);
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    if (!name || phone.replace(/\D/g, "").length < 10 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json(res, 400, { error: "Enter your name, a valid email and phone number." });
    if (password.length < 8 || password.length > 128) return json(res, 400, { error: "Use a password with at least 8 characters." });

    const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "AIzaSyCi2r6tA8wQQBOHq1fj3Mr25fRl5KxksHc";
    const created = await fetch("https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=" + encodeURIComponent(apiKey), {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, returnSecureToken: false })
    });
    const result = await created.json();
    if (!created.ok || !result.localId) {
      const message = result.error?.message || "";
      return json(res, message.includes("EMAIL_EXISTS") ? 409 : 400, { error: message.includes("EMAIL_EXISTS") ? "An account with this email already exists." : "We could not create your account. Check your details and try again." });
    }

    const auth = getAdmin().auth();
    const user = await auth.updateUser(result.localId, { displayName: name, emailVerified: false });
    const baseUrl = process.env.APP_BASE_URL || "https://s-icollection.vercel.app";
    const link = await auth.generateEmailVerificationLink(email, { url: baseUrl, handleCodeInApp: false });
    const resend = new Resend(process.env.RESEND_API_KEY);
    const firstName = esc(name.split(/\s+/)[0]);
    const sent = await resend.emails.send({
      from: process.env.RESEND_FROM_EMAIL || "S&I Collection <otp@paxora.icu>",
      to: [email],
      subject: "Verify your S&I Collection email",
      text: "Hello " + name + ", verify your email address: " + link + "\n\nIf you did not create this account, ignore this email. Built by Paxora.",
      html: '<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:32px;color:#171717"><div style="font-size:13px;font-weight:700;letter-spacing:2px">S&I COLLECTION</div><h1 style="font-size:28px">Verify your email</h1><p>Hello ' + firstName + ',</p><p>Confirm your email address to activate your account.</p><p style="margin:28px 0"><a href="' + esc(link) + '" style="display:inline-block;background:#111;color:#fff;text-decoration:none;padding:15px 24px;border-radius:28px;font-weight:700">Verify email</a></p><p style="font-size:12px;color:#777">If you did not create this account, ignore this email.</p><p style="font-size:12px">Built by Paxora</p></div>'
    });
    if (sent.error) {
      await auth.deleteUser(user.uid).catch(() => {});
      return json(res, 502, { error: "We could not send the verification email. Please try again." });
    }
    await getDb().collection("users").doc(user.uid).set({
      uid: user.uid, email, name, phone, emailVerified: false,
      createdAt: getAdmin().firestore.FieldValue.serverTimestamp(),
      updatedAt: getAdmin().firestore.FieldValue.serverTimestamp()
    }, { merge: true });
    return json(res, 201, { ok: true, message: "Check your inbox and verify your email before signing in." });
  } catch (error) {
    console.error("signup error:", error?.message || error);
    return json(res, 500, { error: "We could not create your account right now." });
  }
};
