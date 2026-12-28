const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const { requireAuth, requireRole } = require("../middleware/auth");
const { ensureAuditTable } = require("../utils/auditLogger");

router.use(requireAuth);
router.use(requireRole(["admin", "staff"]));

/**
 * GET /api/audit-logs?action=&search=&limit=
 */
router.get("/", async (req, res) => {
  const { action, search, limit } = req.query;
  const maxLimit = Math.min(Math.max(parseInt(limit, 10) || 150, 10), 500);

  try {
    await ensureAuditTable(pool);

    const conditions = [];
    const values = [];

    if (action && action !== "all") {
      if (action === "LEAVE_ACTIONS") {
        conditions.push(`action IN ('APPROVE_STEP', 'REJECT_STEP', 'UPDATE_LEAVE_STATUS', 'CANCEL_LEAVE')`);
      } else if (action === "ROLE_ACTIONS") {
        conditions.push(`action IN ('UPDATE_ROLE', 'UPDATE_APPROVAL_CONFIG', 'DELETE_USER')`);
      } else if (action === "DOC_ACTIONS") {
        conditions.push(`action IN ('UPLOAD_DOCUMENT', 'DELETE_DOCUMENT', 'CREATE_ANNOUNCEMENT', 'DELETE_ANNOUNCEMENT')`);
      } else {
        values.push(action);
        conditions.push(`action = $${values.length}`);
      }
    }

    if (search && search.trim()) {
      values.push(`%${search.trim()}%`);
      conditions.push(
        `(actor_name ILIKE $${values.length} OR details ILIKE $${values.length} OR action ILIKE $${values.length})`
      );
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    values.push(maxLimit);

    const result = await pool.query(
      `SELECT id, actor_id, actor_name, actor_role, action, target_type, target_id, details, created_at
       FROM audit_logs
       ${whereClause}
       ORDER BY created_at DESC, id DESC
       LIMIT $${values.length}`,
      values
    );

    res.json(result.rows);
  } catch (err) {
    console.error("getAuditLogs error:", err);
    res.status(500).json({ message: "เกิดข้อผิดพลาดในการดึงประวัติการทำงาน" });
  }
});

module.exports = router;
