const { json } = require("../../_lib/auth");
const { requireMasterAdmin } = require("../../_lib/admin");

module.exports = async function handler(req, res) {
  try {
    const access = await requireMasterAdmin(req, res);
    if (!access) return;
    const { db, user } = access;
    const products = db.collection("products");

    if (req.method === "GET") {
      const snap = await products.orderBy("createdAt", "desc").limit(200).get();
      return json(res, 200, { ok: true, products: snap.docs.map((doc) => ({ id: doc.id, ...doc.data() })) });
    }
    if (req.method !== "POST" && req.method !== "PATCH") return json(res, 405, { error: "Method not allowed." });

    const body = req.body || {};
    const name = String(body.name || "").trim().slice(0, 100);
    const price = Number(body.price);
    const stock = Number(body.stock);
    if (req.method === "POST") {
      if (!name || !Number.isFinite(price) || price <= 0 || !Number.isInteger(stock) || stock < 0) {
        return json(res, 400, { error: "Enter a product name, valid price and stock quantity." });
      }
      const ref = products.doc();
      await ref.set({ name, price, stock, active: true, createdAt: new Date(), updatedAt: new Date(), createdBy: user.email });
      await db.collection("adminAuditLogs").add({ action: "product_created", productId: ref.id, actorEmail: user.email, createdAt: new Date() });
      return json(res, 201, { ok: true, product: { id: ref.id, name, price, stock, active: true } });
    }

    const id = String(body.id || "").trim();
    if (!id) return json(res, 400, { error: "Product ID is required." });
    const patch = { updatedAt: new Date(), updatedBy: user.email };
    if (Number.isInteger(stock) && stock >= 0) patch.stock = stock;
    if (Number.isFinite(price) && price > 0) patch.price = price;
    if (name) patch.name = name;
    if (typeof body.active === "boolean") patch.active = body.active;
    if (Object.keys(patch).length <= 2) return json(res, 400, { error: "No valid product changes supplied." });
    await products.doc(id).update(patch);
    await db.collection("adminAuditLogs").add({ action: "product_updated", productId: id, changes: patch, actorEmail: user.email, createdAt: new Date() });
    return json(res, 200, { ok: true, product: { id, ...patch } });
  } catch (error) {
    return json(res, 500, { error: "Could not process this admin request." });
  }
};
