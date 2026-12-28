const { getDb, json, sameOrigin, requireUser } = require("../../_lib/auth");

function iso(value) {
  if (!value) return null;
  if (typeof value.toDate === "function") return value.toDate().toISOString();
  if (typeof value === "string") return value;
  if (value instanceof Date) return value.toISOString();
  return null;
}

module.exports = async function handler(req, res) {
  if (req.method !== "GET") return json(res, 405, { error: "Method not allowed." });
  if (!sameOrigin(req)) return json(res, 403, { error: "Request origin not allowed." });
  try {
    const user = await requireUser(req);
    const reference = String(req.query?.reference || "").trim().toUpperCase();
    if (!/^SI-[A-F0-9]{8}$/.test(reference)) return json(res, 400, { error: "Enter a valid order reference." });
    const db = getDb();
    const snap = await db.collection("orders").where("userId", "==", user.uid).where("reference", "==", reference).limit(1).get();
    if (snap.empty) return json(res, 404, { error: "We could not find that order in your account." });
    const doc = snap.docs[0];
    const order = doc.data();
    const history = Array.isArray(order.statusHistory) ? order.statusHistory : [{
      status: order.status || "awaiting_store_confirmation",
      note: "Your order enquiry has been recorded.",
      createdAt: iso(order.createdAt)
    }];
    return json(res, 200, {
      ok: true,
      order: {
        id: doc.id, reference: order.reference, status: order.status || "awaiting_store_confirmation",
        paymentStatus: order.paymentStatus || "not_paid", paymentMethod: order.paymentMethod || "to_be_confirmed",
        createdAt: iso(order.createdAt), updatedAt: iso(order.updatedAt),
        items: Array.isArray(order.items) ? order.items : [],
        history: history.map((event) => ({
          status: String(event.status || "updated"),
          note: String(event.note || ""),
          createdAt: iso(event.createdAt)
        }))
      }
    });
  } catch (error) {
    return json(res, error.statusCode || 500, { error: error.statusCode === 401 ? "Please sign in again." : "Could not load order tracking." });
  }
};
