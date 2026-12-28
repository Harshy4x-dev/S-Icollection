const crypto = require("crypto");
const { getAdmin, getDb, emailHash, json, sameOrigin } = require("../../_lib/auth");

const API_KEY = process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "AIzaSyCi2r6tA8wQQBOHq1fj3Mr25fRl5KxksHc";
const WINDOW_MS = 15 * 60 * 1000;
const LOCK_MS = 15 * 60 * 1000;
const MAX_FAILURES = 5;

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { error: "Method not allowed." });
  if (!sameOrigin(req)) return json(res, 403, { error: "Request origin not allowed." });
  try {
    const body = req.body || {};
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 1 || password.length > 256) {
      return json(res, 400, { error: "Check your email and password." });
    }

    const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "unknown").split(",")[0].trim();
    const ipKey = crypto.createHash("sha256").update(ip).digest("hex");
    const db = getDb();
    const now = Date.now();
    const emailRef = db.collection("authLoginLimits").doc("email_" + emailHash(email));
    const ipRef = db.collection("authLoginLimits").doc("ip_" + ipKey);
    let blockedUntil = 0;

    await db.runTransaction(async (tx) => {
      const [emailSnap, ipSnap] = await Promise.all([tx.get(emailRef), tx.get(ipRef)]);
      const e = emailSnap.exists ? emailSnap.data() : {};
      const p = ipSnap.exists ? ipSnap.data() : {};
      blockedUntil = Math.max(Number(e.lockUntil) || 0, Number(p.lockUntil) || 0);
    });
    if (blockedUntil > now) {
      res.setHeader("Retry-After", String(Math.ceil((blockedUntil - now) / 1000)));
      return json(res, 429, { error: "Too many failed attempts. Try again later." });
    }

    const response = await fetch("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=" + encodeURIComponent(API_KEY), {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, returnSecureToken: false })
    });
    const result = await response.json();
    if (!response.ok || !result.localId) {
      let lockNow = false;
      await db.runTransaction(async (tx) => {
        const [emailSnap, ipSnap] = await Promise.all([tx.get(emailRef), tx.get(ipRef)]);
        const e = emailSnap.exists ? emailSnap.data() : {};
        const p = ipSnap.exists ? ipSnap.data() : {};
        const ec = e.windowStart > now - WINDOW_MS ? (Number(e.failures) || 0) : 0;
        const pc = p.windowStart > now - WINDOW_MS ? (Number(p.failures) || 0) : 0;
        const nextE = ec + 1, nextP = pc + 1;
        const lockUntil = nextE >= MAX_FAILURES || nextP >= MAX_FAILURES ? now + LOCK_MS : 0;
        tx.set(emailRef, { windowStart: ec ? e.windowStart : now, failures: nextE, lockUntil, updatedAt: now });
        tx.set(ipRef, { windowStart: pc ? p.windowStart : now, failures: nextP, lockUntil, updatedAt: now });
        lockNow = !!lockUntil;
      });
      return json(res, lockNow ? 429 : 401, { error: lockNow ? "Too many failed attempts. Try again in 15 minutes." : "Email or password is incorrect." });
    }

    const auth = getAdmin().auth();
    const user = await auth.getUser(result.localId);
    if (!user.emailVerified) return json(res, 403, { error: "Verify your email before signing in. Request a new six-digit code from the verification screen." });

    await db.runTransaction(async (tx) => {
      tx.delete(emailRef);
      tx.set(ipRef, { windowStart: now, failures: 0, lockUntil: 0, updatedAt: now }, { merge: true });
    });
    const [customToken] = await Promise.all([
      auth.createCustomToken(user.uid),
      db.collection("users").doc(user.uid).set({
        uid: user.uid, email: user.email || email,
        lastLoginAt: getAdmin().firestore.FieldValue.serverTimestamp()
      }, { merge: true }),
      db.collection("users").doc(user.uid).collection("activities").add({
        type: "sign_in", title: "Signed in", detail: "You signed in with your password.",
        createdAt: getAdmin().firestore.FieldValue.serverTimestamp()
      })
    ]);
    return json(res, 200, { ok: true, customToken, user: { uid: user.uid, email: user.email, name: user.displayName || "" } });
  } catch (error) {
    console.error("password-login error:", error?.message || error);
    return json(res, 500, { error: "Unable to sign in right now. Please try again." });
  }
};
