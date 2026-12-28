const admin = require("firebase-admin");
const crypto = require("crypto");

function getAdmin() {
  if (!admin.apps.length) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON is not configured.");
    const serviceAccount = JSON.parse(raw);
    if (serviceAccount.private_key) serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, "\n");
    admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
  }
  return admin;
}

function getDb() {
  return getAdmin().firestore();
}

function emailHash(email) {
  return crypto.createHash("sha256").update(email).digest("hex");
}

function otpHash(email, challengeId, code) {
  const secret = process.env.OTP_HASH_SECRET || process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!secret) throw new Error("OTP hashing secret is not configured.");
  return crypto.createHmac("sha256", secret).update(email + ":" + challengeId + ":" + code).digest("hex");
}

function safeEqual(a, b) {
  const left = Buffer.from(String(a || ""), "hex");
  const right = Buffer.from(String(b || ""), "hex");
  return left.length === right.length && left.length > 0 && crypto.timingSafeEqual(left, right);
}

function json(res, status, payload) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.status(status).json(payload);
}

function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    return new URL(origin).host === req.headers.host;
  } catch (_) {
    return false;
  }
}

module.exports = { getAdmin, getDb, emailHash, otpHash, safeEqual, json, sameOrigin };
