/**
 * ระบบบันทึกประวัติการทำงานสำคัญ (Audit Log)
 * รองรับทั้ง PostgreSQL (Supabase) และ SQLite
 */

let auditTableEnsured = false;

async function ensureAuditTable(pool) {
  if (auditTableEnsured) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS audit_logs (
        id SERIAL PRIMARY KEY,
        actor_id INTEGER,
        actor_name VARCHAR(255),
        actor_role VARCHAR(50),
        action VARCHAR(100) NOT NULL,
        target_type VARCHAR(50),
        target_id INTEGER,
        details TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    auditTableEnsured = true;
  } catch (err) {
    console.error("ensureAuditTable warning:", err.message);
  }
}

async function logAudit(pool, { actor, action, targetType = null, targetId = null, details = "" }) {
  try {
    await ensureAuditTable(pool);
    const actorId = actor?.id || null;
    let actorName = actor?.full_name || null;
    const actorRole = actor?.role || null;

    if (!actorName && actorId) {
      const uRes = await pool.query("SELECT full_name FROM users WHERE id = $1", [actorId]);
      actorName = uRes.rows[0]?.full_name || "ผู้ใช้งานระบบ";
    }

    await pool.query(
      `INSERT INTO audit_logs (actor_id, actor_name, actor_role, action, target_type, target_id, details)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [actorId, actorName || "ระบบ", actorRole, action, targetType, targetId ? parseInt(targetId, 10) : null, details]
    );
  } catch (err) {
    console.error("logAudit warning:", err.message);
  }
}

module.exports = {
  ensureAuditTable,
  logAudit,
};
