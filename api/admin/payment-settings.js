const { json } = require("../../_lib/auth");
const { requireMasterAdmin } = require("../../_lib/admin");

const DEFAULT_DETAILS = {
  bankName: "OPay",
  accountNumber: "7036676981",
  accountName: "Ifeoluwa Mariam Amoo",
  currency: "NGN"
};

module.exports = async function handler(req, res) {
  try {
    const access = await requireMasterAdmin(req, res);
    if (!access) return;
    const { db, user } = access;
    const ref = db.collection("storeSettings").doc("payment");

    if (req.method === "GET") {
      const snap = await ref.get();
      const saved = snap.exists ? snap.data() : {};
      return json(res, 200, { ok: true, settings: {
        bankName: saved.bankName || DEFAULT_DETAILS.bankName,
        accountNumber: saved.accountNumber || DEFAULT_DETAILS.accountNumber,
        accountName: saved.accountName || DEFAULT_DETAILS.accountName,
        currency: saved.currency || DEFAULT_DETAILS.currency,
        updatedAt: saved.updatedAt || null
      }});
    }

    if (req.method !== "PATCH") {
      res.setHeader("Allow", "GET, PATCH");
      return json(res, 405, { error: "Method not allowed." });
    }

    const bankName = String(req.body?.bankName || "").trim().slice(0, 60);
    const accountNumber = String(req.body?.accountNumber || "").replace(/\s+/g, "").slice(0, 30);
    const accountName = String(req.body?.accountName || "").trim().slice(0, 100);
    const currency = String(req.body?.currency || "NGN").trim().toUpperCase();

    if (!bankName || !/^[0-9]{8,20}$/.test(accountNumber) || !accountName || !/^[A-Z]{3}$/.test(currency)) {
      return json(res, 400, { error: "Enter a bank name, valid account number, account name and 3-letter currency." });
    }

    const settings = { bankName, accountNumber, accountName, currency, updatedAt: new Date(), updatedBy: user.email };
    await ref.set(settings, { merge: true });
    await db.collection("adminAuditLogs").add({
      action: "payment_details_updated",
      changes: { bankName, accountNumber, accountName, currency },
      actorEmail: user.email,
      createdAt: new Date()
    });
    return json(res, 200, { ok: true, settings: { bankName, accountNumber, accountName, currency } });
  } catch (error) {
    return json(res, error.statusCode || 500, { error: "Could not process this admin request." });
  }
};
