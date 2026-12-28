const { getAdmin, getDb, json, sameOrigin, requireUser } = require("../../_lib/auth");

const ALLOWED = new Set(["confirmed", "processing", "dispatched", "delivered", "cancelled"]);

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { error: "Method not allowed." });
  if (!sameOrigin(req)) return json(res, 403, { error: "Request origin not allowed." });
  try {
    const actor = await requireUser(req);
    if (actor.admin !== true) return json(res, 403, { error: "Admin access required." });
    const body = req.body || {};
    const orderId = String(body.orderId || "").trim();
    const status = String(body.status || "").trim().toLowerCase();
    const note = String(body.note || "").trim().slice(0, 240);
    if (!orderId || !ALLOWED.has(status)) return json(res, 400, { error: "Choose a valid order status." });

    const adminSdk = getAdmin();
    const db = getDb();
    const orderRef = db.collection("orders").doc(orderId);
    const snap = await orderRef.get();
    if (!snap.exists) return json(res, 404, { error: "Order not found." });
    const order = snap.data();
    if (order.status === "delivered" || order.status === "cancelled") {
      return json(res, 409, { error: "This order is already closed." });
    }
    const event = {
      status, note: note || ("Order status updated to " + status.replace(/_/g, " ") + "."),
      createdAt: new Date().toISOString(), updatedBy: actor.uid
    };
    const batch = db.batch();
    batch.update(orderRef, {
      status, updatedAt: adminSdk.firestore.FieldValue.serverTimestamp(),
      statusHistory: adminSdk.firestore.FieldValue.arrayUnion(event)
    });
    if (order.userId) {
      const activityRef = db.collection("users").doc(order.userId).collection("activities").doc();
      batch.set(activityRef, {
        type: "order_status", title: "Order " + status.replace(/_/g, " "),
        detail: "Order " + (order.reference || orderId) + (note ? ": " + note : " status updated."),
        orderId, createdAt: adminSdk.firestore.FieldValue.serverTimestamp()
      });
    }
    await batch.commit();
    return json(res, 200, { ok: true, reference: order.reference, status });
  } catch (error) {
    return json(res, error.statusCode || 500, { error: error.statusCode === 401 ? "Please sign in again." : "Could not update this order." });
  }
};
