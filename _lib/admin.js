const { getDb, json, sameOrigin, requireUser } = require("./auth");

async function requireMasterAdmin(req, res) {
  if (!sameOrigin(req)) {
    json(res, 403, { error: "Request origin not allowed." });
    return null;
  }
  const user = await requireUser(req);
  const allowedEmail = String(process.env.MASTER_ADMIN_EMAIL || "").trim().toLowerCase();
  if (!allowedEmail) {
    json(res, 503, { error: "Admin access is not configured yet." });
    return null;
  }
  if (!user.email_verified || String(user.email || "").toLowerCase() !== allowedEmail) {
    json(res, 403, { error: "You do not have permission to access the admin portal." });
    return null;
  }
  return { user, db: getDb() };
}

module.exports = { requireMasterAdmin };
