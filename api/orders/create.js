const crypto = require("crypto");
const { getAdmin, getDb, json, sameOrigin, requireUser } = require("../../_lib/auth");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { error: "Method not allowed." });
  if (!sameOrigin(req)) return json(res, 403, { error: "Request origin not allowed." });
  try {
    const user = await requireUser(req);
    const body = req.body || {};
    const name = String(body.name || "").trim().slice(0, 100);
    const phone = String(body.phone || "").trim().slice(0, 30);
    const address = String(body.address || "").trim().slice(0, 500);
    const alternatePhone = String(body.alternatePhone || "").trim().slice(0, 30);
    const items = Array.isArray(body.items) ? body.items.slice(0, 4).map((item) => ({
      name: String(item.name || "").slice(0, 80),
      quantity: Math.max(0, Math.min(20, Math.floor(Number(item.quantity) || 0)))
    })).filter((item) => item.quantity > 0) : [];
    if (!name || phone.replace(/\D/g, "").length < 10 || !address || !items.length) {
      return json(res, 400, { error: "Add your delivery details and at least one item." });
    }
    const db = getDb();
    const adminSdk = getAdmin();
    const ref = db.collection("orders").doc();
    const reference = "SI-" + crypto.randomBytes(4).toString("hex").toUpperCase();
    const now = adminSdk.firestore.FieldValue.serverTimestamp();
    const order = {
      id: ref.id, reference, userId: user.uid, customer: { name, email: user.email || "", phone, alternatePhone },
      deliveryAddress: address, items, status: "awaiting_store_confirmation",
      paymentStatus: "not_paid", paymentMethod: "to_be_confirmed",
      source: "whatsapp_enquiry", createdAt: now, updatedAt: now,\n      statusHistory: [{ status: "awaiting_store_confirmation", note: "Your order enquiry has been recorded and is awaiting store confirmation.", createdAt: new Date().toISOString() }]
    };
    const activity = {
      type: "order_enquiry", title: "Order enquiry sent",
      detail: "Order " + reference + " was recorded for store confirmation.",
      orderId: ref.id, createdAt: now
    };
    await Promise.all([
      ref.set(order),
      db.collection("users").doc(user.uid).collection("activities").add(activity)
    ]);
    return json(res, 201, { ok: true, order: { id: ref.id, reference, status: order.status, paymentStatus: order.paymentStatus } });
  } catch (error) {
    return json(res, error.statusCode || 500, { error: error.statusCode === 401 ? "Please sign in again." : "Could not save this order. Please try again." });
  }
};
