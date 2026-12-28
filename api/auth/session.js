const { getAdmin, getDb, json, sameOrigin, requireUser } = require("../../_lib/auth");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { error: "Method not allowed." });
  if (!sameOrigin(req)) return json(res, 403, { error: "Request origin not allowed." });
  try {
    const user = await requireUser(req);
    if (!user.email_verified) return json(res, 403, { error: "Verify your email before continuing." });
    const db = getDb();
    const adminSdk = getAdmin();
    const profile = db.collection("users").doc(user.uid);
    await Promise.all([
      profile.set({
        uid: user.uid, email: user.email || "", name: user.name || "",
        emailVerified: true, lastLoginAt: adminSdk.firestore.FieldValue.serverTimestamp()
      }, { merge: true }),
      profile.collection("activities").add({
        type: "sign_in", title: "Signed in", detail: "You signed in to your account.",
        createdAt: adminSdk.firestore.FieldValue.serverTimestamp()
      })
    ]);
    return json(res, 200, { ok: true });
  } catch (error) {
    return json(res, error.statusCode || 500, { error: error.statusCode === 401 ? "Please sign in again." : "Could not record your sign-in." });
  }
};
