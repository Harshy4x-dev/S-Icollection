const { getDb, json, sameOrigin, requireUser } = require("../../_lib/auth");

function iso(value) {
  if (!value) return null;
  if (typeof value.toDate === "function") return value.toDate().toISOString();
  if (value instanceof Date) return value.toISOString();
  return null;
}

module.exports = async function handler(req, res) {
  if (req.method !== "GET") return json(res, 405, { error: "Method not allowed." });
  if (!sameOrigin(req)) return json(res, 403, { error: "Request origin not allowed." });
  try {
    const user = await requireUser(req);
    const db = getDb();
    const profileRef = db.collection("users").doc(user.uid);
    const [profileSnap, ordersSnap, activitySnap] = await Promise.all([
      profileRef.get(),
      db.collection("orders").where("userId", "==", user.uid).limit(30).get(),
      profileRef.collection("activities").orderBy("createdAt", "desc").limit(20).get()
    ]);
    const profile = profileSnap.exists ? profileSnap.data() : {};
    const orders = ordersSnap.docs.map((doc) => {
      const d = doc.data();
      return {
        id: doc.id, reference: d.reference || doc.id.slice(0, 8).toUpperCase(),
        status: d.status || "awaiting_store_confirmation",
        paymentStatus: d.paymentStatus || "not_paid",
        createdAt: iso(d.createdAt), items: Array.isArray(d.items) ? d.items : [],
        itemCount: Array.isArray(d.items) ? d.items.reduce((n, item) => n + (Number(item.quantity) || 0), 0) : 0
      };
    });
    orders.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));\n    const activities = activitySnap.docs.map((doc) => {
      const d = doc.data();
      return { id: doc.id, type: d.type || "activity", title: d.title || "Account activity", detail: d.detail || "", createdAt: iso(d.createdAt) };
    });
    return json(res, 200, {
      ok: true,
      profile: { name: profile.name || user.name || "", email: profile.email || user.email || "", phone: profile.phone || "" },
      orders, activities
    });
  } catch (error) {
    return json(res, error.statusCode || 500, { error: error.statusCode === 401 ? "Please sign in again." : "Could not load your account right now." });
  }
};
