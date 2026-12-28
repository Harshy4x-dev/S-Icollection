const { getDb, json } = require("../_lib/auth");

function iso(value) {
  if (!value) return null;
  if (typeof value.toDate === "function") return value.toDate().toISOString();
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string") return value;
  return null;
}

// Public, read-only catalogue. Product creation and changes remain admin-only.
module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return json(res, 405, { error: "Method not allowed." });
  }

  try {
    const db = getDb();
    const snap = await db.collection("products")
      .where("active", "==", true)
      .limit(200)
      .get();

    const products = snap.docs.map((doc) => {
      const data = doc.data() || {};
      return {
        id: doc.id,
        name: String(data.name || ""),
        description: String(data.description || ""),
        category: String(data.category || ""),
        price: Number(data.price || 0),
        stock: Math.max(0, Number(data.stock || 0)),
        imageUrl: typeof data.imageUrl === "string" ? data.imageUrl : "",
        createdAt: iso(data.createdAt),
        updatedAt: iso(data.updatedAt)
      };
    }).filter((product) =>
      product.name && Number.isFinite(product.price) && product.price > 0
    );

    return json(res, 200, { ok: true, products });
  } catch (error) {
    console.error("public catalogue error:", error?.message || error);
    return json(res, 500, { error: "The product catalogue is temporarily unavailable." });
  }
};
