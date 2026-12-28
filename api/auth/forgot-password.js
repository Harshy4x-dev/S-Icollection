const { Resend } = require("resend");
const { getAdmin, json, sameOrigin } = require("../../_lib/auth");

const esc = (v) => String(v || "").replace(/[&<>"']/g, (c) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { error: "Method not allowed." });
  if (!sameOrigin(req)) return json(res, 403, { error: "Request origin not allowed." });
  const generic = { ok: true, message: "If an account exists for that email, a password reset link will arrive shortly." };
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json(res, 200, generic);
    if (!process.env.RESEND_API_KEY) return json(res, 503, { error: "Password reset email is not configured." });
    const auth = getAdmin().auth();
    let link;
    try {
      await auth.getUserByEmail(email);
      link = await auth.generatePasswordResetLink(email, {
        url: process.env.APP_BASE_URL || "https://s-icollection.vercel.app",
        handleCodeInApp: false
      });
    } catch (error) {
      if (error.code === "auth/user-not-found") return json(res, 200, generic);
      throw error;
    }
    const resend = new Resend(process.env.RESEND_API_KEY);
    const sent = await resend.emails.send({
      from: process.env.RESEND_FROM_EMAIL || "S&I Collection <otp@paxora.icu>",
      to: [email],
      subject: "Reset your S&I Collection password",
      text: "Use this secure link to reset your password: " + link + "\n\nIf you did not request this, ignore this email. Built by Paxora.",
      html: '<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:32px;color:#171717"><div style="font-size:13px;font-weight:700;letter-spacing:2px">S&I COLLECTION</div><h1 style="font-size:28px">Reset your password</h1><p>We received a request to reset your account password.</p><p style="margin:28px 0"><a href="' + esc(link) + '" style="display:inline-block;background:#111;color:#fff;text-decoration:none;padding:15px 24px;border-radius:28px;font-weight:700">Reset password</a></p><p style="font-size:13px;color:#666">If you did not request this, you can ignore this email.</p><p style="font-size:12px">Built by Paxora</p></div>'
    });
    if (sent.error) return json(res, 502, { error: "We could not send the reset email. Try again shortly." });
    return json(res, 200, generic);
  } catch (error) {
    console.error("forgot-password error:", error?.message || error);
    return json(res, 500, { error: "Unable to process that request right now." });
  }
};
