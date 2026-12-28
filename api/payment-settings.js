const { getDb, json } = require("../_lib/auth");

const DEFAULT_DETAILS = {
  bankName: "OPay",
  accountNumber: "7036676981",
  accountName: "Ifeoluwa Mariam Amoo",
  currency: "NGN"
};

// Checkout may read the current destination; only the master-admin endpoint can change it.
module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return json(res, 405, { error: "Method not allowed." });
  }
  try {
    const snap = await getDb().collection("storeSettings").doc("payment").get();
    const saved = snap.exists ? snap.data() : {};
    return json(res, 200, {
      ok: true,
      settings: {
        bankName: saved.bankName || DEFAULT_DETAILS.bankName,
        accountNumber: saved.accountNumber || DEFAULT_DETAILS.accountNumber,
        accountName: saved.accountName || DEFAULT_DETAILS.accountName,
        currency: saved.currency || DEFAULT_DETAILS.currency
      }
    });
  } catch (error) {
    console.error("payment settings read failed:", error?.message || error);
    return json(res, 500, { error: "Payment details are temporarily unavailable." });
  }
};
