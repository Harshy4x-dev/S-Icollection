const { json } = require("../../_lib/auth");
const { requireMasterAdmin } = require("../../_lib/admin");

const STATUSES = new Set([
  "awaiting_store_confirmation", "confirmed", "processing", "dispatched", "delivered", "cancelled"
]);
const PAYMENTS = new Set(["not_paid", "pending_review", "paid", "failed"]);

function iso(value) {
  if (!value) return null;
  if (typeof value.toDate === "function") return value.toDate().toISOString();
  if (typeof value === "string") return value;
  if (value instanceof Date) return value.toISOString();
  return null;
}

module.exports = async function handler(req, res) {
  try {
    const access = await requireMasterAdmin(req, res);
    if (!access) return;
    const { db, user } = access;

    if (req.method === "GET") {
      const snap = await db.collection("orders").orderBy("createdAt", "desc").limit(100).get();
      const orders = snap.docs.map((doc) => {
        const d = doc.data();
        return {
          id: doc.id, reference: d.reference || doc.id.slice(0, 8).toUpperCase(),
          customer: d.customer || {}, deliveryAddress: d.deliveryAddress || "",
          items: Array.isArray(d.items) ? d.items : [],
          status: d.status || "awaiting_store_confirmation",
          paymentStatus: d.paymentStatus || "not_paid",
          paymentMethod: d.paymentMethod || "to_be_confirmed",
          paymentEvidenceUrl: d.paymentEvidenceUrl || "",
          trackingNumber: d.trackingNumber || "",
          createdAt: iso(d.createdAt), updatedAt: iso(d.updatedAt),
          statusHistory: Array.isArray(d.statusHistory) ? d.statusHistory : []
        };
      });
      return json(res, 200, { ok: true, orders });
    }

    if (req.method !== "PATCH") return json(res, 405, { error: "Method not allowed." });
    const body = req.body || {};
    const orderId = String(body.orderId || "").trim();
    if (!orderId) return json(res, 400, { error: "Order ID is required." });
    const hasStatus = Object.prototype.hasOwnProperty.call(body, "status");
    const hasPayment = Object.prototype.hasOwnProperty.call(body, "paymentStatus");
    const trackingNumber = body.trackingNumber == null ? null : String(body.trackingNumber).trim().slice(0, 100);
    const note = String(body.note || "").trim().slice(0, 300);
    if (!hasStatus && !hasPayment && trackingNumber === null) return json(res, 400, { error: "No order changes were supplied." });
    if (hasStatus && !STATUSES.has(String(body.status))) return json(res, 400, { error: "Invalid order status." });
    if (hasPayment && !PAYMENTS.has(String(body.paymentStatus))) return json(res, 400, { error: "Invalid payment status." });

    const ref = db.collection("orders").doc(orderId);
    const result = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw Object.assign(new Error("Order not found."), { statusCode: 404 });
      const current = snap.data();
      const now = new Date().toISOString();
      const patch = { updatedAt: new Date() };
      if (hasStatus && current.status !== body.status) {
        patch.status = body.status;
        patch.statusHistory = [...(Array.isArray(current.statusHistory) ? current.statusHistory : []), {
          status: body.status, note: note || "Order status updated by the store.",
          createdAt: now, updatedBy: user.email
        }];
      }
      if (hasPayment && current.paymentStatus !== body.paymentStatus) {
        patch.paymentStatus = body.paymentStatus;
        patch.paymentHistory = [...(Array.isArray(current.paymentHistory) ? current.paymentHistory : []), {
          status: body.paymentStatus,
          note: note || (body.paymentStatus === "paid" ? "Payment manually verified by admin." : "Payment status updated by admin."),
          createdAt: now, updatedBy: user.email
        }];
      }
      if (trackingNumber !== null) patch.trackingNumber = trackingNumber;
      tx.update(ref, patch);
      const activityRef = db.collection("adminAuditLogs").doc();
      tx.set(activityRef, {
        action: "order_updated", orderId, reference: current.reference || orderId,
        changes: { ...(hasStatus ? { status: body.status } : {}), ...(hasPayment ? { paymentStatus: body.paymentStatus } : {}), ...(trackingNumber !== null ? { trackingNumber } : {}) },
        note, actorEmail: user.email, createdAt: new Date()
      });
      return { id: orderId, ...patch };
    });
    return json(res, 200, { ok: true, order: result });
  } catch (error) {
    return json(res, error.statusCode || 500, { error: error.statusCode === 404 ? error.message : "Could not process this admin request." });
  }
};
