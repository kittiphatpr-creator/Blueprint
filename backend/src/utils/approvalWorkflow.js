/**
 * ระบบสายการยืนยันคำขอลาแบบหลายขั้นตอนตามแบบฟอร์ม มหาวิทยาลัยกาฬสินธุ์ (6 ลำดับ)
 * กฎหลัก: "ถ้าไม่กดยืนยันครบทุกคนที่กำหนดไว้ คำขอลาจะยังไม่ผ่านอนุมัติ (ไม่สามารถลาได้)"
 *
 * ลำดับตามแบบฟอร์ม มกส.:
 *  Step 1 (เอกสาร ❹): ผู้ตรวจสอบ
 *  Step 2 (เอกสาร ❺): ผู้บังคับบัญชาผู้ตรวจสอบ
 *  Step 3 (เอกสาร ❻): ผู้บังคับบัญชาผู้ตรวจสอบเหนือขึ้นไป
 *  Step 4 (เอกสาร ❷): ผู้บังคับบัญชาชั้นต้น
 *  Step 5 (เอกสาร ❸): ผู้บังคับบัญชาเหนือขึ้นไป
 *  Step 6 (เอกสาร ❼): ผู้มีอำนาจออกคำสั่ง (อนุญาต / ไม่อนุญาต)
 */

const DEFAULT_APPROVAL_STEPS = [
  {
    step_order: 1,
    doc_number: "4",
    title: "ผู้ตรวจสอบ",
    description: "เจ้าหน้าที่ตรวจสอบสถิติวันลา (ช่อง ❹ ในแบบฟอร์ม)",
  },
  {
    step_order: 2,
    doc_number: "5",
    title: "ผู้บังคับบัญชาผู้ตรวจสอบ",
    description: "หัวหน้างานบุคคล / หัวหน้าสำนักงาน (ช่อง ❺ ในแบบฟอร์ม)",
  },
  {
    step_order: 3,
    doc_number: "6",
    title: "ผู้บังคับบัญชาผู้ตรวจสอบเหนือขึ้นไป",
    description: "ผู้อำนวยการกอง / ผู้บังคับบัญชาระดับสูงฝ่ายตรวจสอบ (ช่อง ❻ ในแบบฟอร์ม)",
  },
  {
    step_order: 4,
    doc_number: "2",
    title: "ผู้บังคับบัญชาชั้นต้น",
    description: "ความเห็นผู้บังคับบัญชาชั้นต้น / หัวหน้าสาขาวิชา (ช่อง ❷ ในแบบฟอร์ม)",
  },
  {
    step_order: 5,
    doc_number: "3",
    title: "ผู้บังคับบัญชาเหนือขึ้นไป",
    description: "ความเห็นผู้บังคับบัญชาเหนือขึ้นไป / รองคณบดี (ช่อง ❸ ในแบบฟอร์ม)",
  },
  {
    step_order: 6,
    doc_number: "7",
    title: "ผู้มีอำนาจออกคำสั่ง (อนุญาต/ไม่อนุญาต)",
    description: "คณบดี / อธิการบดี ผู้มีอำนาจสั่งอนุญาตขั้นสุดท้าย (ช่อง ❼ ในแบบฟอร์ม)",
  },
];

let tablesEnsured = false;

async function ensureApprovalTables(pool) {
  if (tablesEnsured) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS approval_steps_config (
        step_order INTEGER PRIMARY KEY,
        doc_number VARCHAR(10),
        title VARCHAR(255) NOT NULL,
        description TEXT,
        approver_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        is_active INTEGER NOT NULL DEFAULT 1,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS leave_request_approvals (
        id SERIAL PRIMARY KEY,
        leave_request_id INTEGER NOT NULL REFERENCES leave_requests(id) ON DELETE CASCADE,
        step_order INTEGER NOT NULL,
        doc_number VARCHAR(10),
        step_title VARCHAR(255) NOT NULL,
        assigned_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'pending',
        acted_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
        acted_by_name VARCHAR(255),
        acted_by_position VARCHAR(255),
        comment TEXT,
        acted_at TIMESTAMP,
        UNIQUE (leave_request_id, step_order)
      );
    `);

    // Seed default 6 steps if empty
    const existing = await pool.query(`SELECT COUNT(*) AS cnt FROM approval_steps_config`);
    const cnt = Number(existing.rows[0]?.cnt) || 0;
    if (cnt === 0) {
      // หา default user จาก role ที่มีในระบบเพื่อให้พร้อมใช้งานทันที
      const usersRes = await pool.query(`SELECT id, role FROM users ORDER BY id ASC`);
      const staffUser = usersRes.rows.find((u) => u.role === "staff");
      const headUser = usersRes.rows.find((u) => u.role === "head");
      const adminUser = usersRes.rows.find((u) => u.role === "admin");

      const defaultApproverMap = {
        1: staffUser?.id || adminUser?.id || null,
        2: staffUser?.id || adminUser?.id || null,
        3: adminUser?.id || null,
        4: headUser?.id || adminUser?.id || null,
        5: headUser?.id || adminUser?.id || null,
        6: adminUser?.id || null,
      };

      for (const s of DEFAULT_APPROVAL_STEPS) {
        await pool.query(
          `INSERT INTO approval_steps_config (step_order, doc_number, title, description, approver_user_id, is_active)
           VALUES ($1, $2, $3, $4, $5, 1)
           ON CONFLICT (step_order) DO NOTHING`,
          [s.step_order, s.doc_number, s.title, s.description, defaultApproverMap[s.step_order]]
        );
      }
    }

    tablesEnsured = true;
  } catch (err) {
    console.error("ensureApprovalTables warning:", err.message);
  }
}

async function getApprovalConfig(pool) {
  await ensureApprovalTables(pool);
  const res = await pool.query(`
    SELECT c.step_order, c.doc_number, c.title, c.description,
           c.approver_user_id, c.is_active,
           u.full_name AS approver_name, u.position AS approver_position,
           u.role AS approver_role, u.email AS approver_email
    FROM approval_steps_config c
    LEFT JOIN users u ON u.id = c.approver_user_id
    ORDER BY c.step_order ASC
  `);
  return res.rows.map((r) => ({
    ...r,
    is_active: Boolean(r.is_active),
  }));
}

async function saveApprovalConfig(pool, steps) {
  await ensureApprovalTables(pool);
  for (const s of steps) {
    const order = parseInt(s.step_order, 10);
    if (!order || order < 1 || order > 6) continue;
    const approverId = s.approver_user_id ? parseInt(s.approver_user_id, 10) : null;
    const isActive = s.is_active === false || s.is_active === 0 ? 0 : 1;
    await pool.query(
      `UPDATE approval_steps_config
       SET title = COALESCE($1, title),
           approver_user_id = $2,
           is_active = $3,
           updated_at = NOW()
       WHERE step_order = $4`,
      [s.title || null, approverId, isActive, order]
    );
  }

  // ซิงก์ผังผู้ยืนยันใหม่เข้ากับคำขอที่ยังรออนุมัติ (pending) และขั้นตอนที่ยังไม่ได้กดยืนยัน
  try {
    const freshConfig = await getApprovalConfig(pool);
    const pendingReqs = await pool.query(`SELECT id FROM leave_requests WHERE status = 'pending'`);
    for (const pr of pendingReqs.rows || []) {
      const reqId = pr.id;
      for (const cfg of freshConfig) {
        if (!cfg.is_active) {
          await pool.query(
            `DELETE FROM leave_request_approvals
             WHERE leave_request_id = $1 AND step_order = $2 AND status = 'pending'`,
            [reqId, cfg.step_order]
          );
        } else {
          await pool.query(
            `INSERT INTO leave_request_approvals
              (leave_request_id, step_order, doc_number, step_title, assigned_user_id, status)
             VALUES ($1, $2, $3, $4, $5, 'pending')
             ON CONFLICT (leave_request_id, step_order) DO NOTHING`,
            [reqId, cfg.step_order, cfg.doc_number, cfg.title, cfg.approver_user_id || null]
          );
          await pool.query(
            `UPDATE leave_request_approvals
             SET assigned_user_id = $1, step_title = $2
             WHERE leave_request_id = $3 AND step_order = $4 AND status = 'pending'`,
            [cfg.approver_user_id || null, cfg.title, reqId, cfg.step_order]
          );
        }
      }
    }
  } catch (syncErr) {
    console.error("saveApprovalConfig pending sync warning:", syncErr.message);
  }

  return getApprovalConfig(pool);
}

/**
 * สร้างรายการขั้นตอนการยืนยัน (1..6) ให้กับคำขอลาที่สร้างใหม่ (หรือคำขอเก่าที่ยังไม่มี)
 */
async function initRequestApprovalSteps(pool, leaveRequestId, initialStatus = "pending") {
  await ensureApprovalTables(pool);
  const existing = await pool.query(
    `SELECT COUNT(*) AS cnt FROM leave_request_approvals WHERE leave_request_id = $1`,
    [leaveRequestId]
  );
  if (Number(existing.rows[0]?.cnt) > 0) return;

  const config = await getApprovalConfig(pool);
  const activeSteps = config.filter((c) => c.is_active);
  const stepsToUse = activeSteps.length > 0 ? activeSteps : config;

  for (const s of stepsToUse) {
    await pool.query(
      `INSERT INTO leave_request_approvals
        (leave_request_id, step_order, doc_number, step_title, assigned_user_id, status)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (leave_request_id, step_order) DO NOTHING`,
      [
        leaveRequestId,
        s.step_order,
        s.doc_number,
        s.title,
        s.approver_user_id || null,
        initialStatus === "approved" ? "approved" : "pending",
      ]
    );
  }
}

/**
 * แนบข้อมูล approval_steps และสถิติ (approved_count / total_steps) ให้กับรายการคำขอลาทั้งหมด
 */
async function attachApprovalStepsToRequests(pool, requests) {
  if (!Array.isArray(requests) || requests.length === 0) return requests;
  await ensureApprovalTables(pool);

  // ตรวจสอบว่าคำขอ pending ที่ยังไม่มีแถวใน leave_request_approvals ให้สร้างอัตโนมัติ
  const allStepsRes = await pool.query(`
    SELECT a.id, a.leave_request_id, a.step_order, a.doc_number, a.step_title,
           a.assigned_user_id, a.status, a.acted_by, a.acted_by_name,
           a.acted_by_position, a.comment, a.acted_at,
           u.full_name AS assigned_user_name, u.position AS assigned_user_position, u.role AS assigned_user_role
    FROM leave_request_approvals a
    LEFT JOIN users u ON u.id = a.assigned_user_id
    ORDER BY a.leave_request_id ASC, a.step_order ASC
  `);

  const byReq = new Map();
  for (const row of allStepsRes.rows || []) {
    const reqId = Number(row.leave_request_id);
    if (!byReq.has(reqId)) byReq.set(reqId, []);
    byReq.get(reqId).push(row);
  }

  for (const req of requests) {
    const reqId = Number(req.id);
    let steps = byReq.get(reqId);
    if (!steps || steps.length === 0) {
      await initRequestApprovalSteps(pool, reqId, req.status);
      const fresh = await pool.query(
        `SELECT a.id, a.leave_request_id, a.step_order, a.doc_number, a.step_title,
                a.assigned_user_id, a.status, a.acted_by, a.acted_by_name,
                a.acted_by_position, a.comment, a.acted_at,
                u.full_name AS assigned_user_name, u.position AS assigned_user_position, u.role AS assigned_user_role
         FROM leave_request_approvals a
         LEFT JOIN users u ON u.id = a.assigned_user_id
         WHERE a.leave_request_id = $1
         ORDER BY a.step_order ASC`,
        [reqId]
      );
      steps = fresh.rows || [];
    }

    const totalSteps = steps.length;
    const approvedCount = steps.filter((s) => s.status === "approved").length;
    const rejectedCount = steps.filter((s) => s.status === "rejected").length;
    const pendingCount = steps.filter((s) => s.status === "pending").length;

    req.approval_steps = steps;
    req.approval_summary = {
      total_steps: totalSteps,
      approved_count: approvedCount,
      rejected_count: rejectedCount,
      pending_count: pendingCount,
      is_fully_approved: totalSteps > 0 && approvedCount === totalSteps && rejectedCount === 0,
    };
  }

  return requests;
}

module.exports = {
  DEFAULT_APPROVAL_STEPS,
  ensureApprovalTables,
  getApprovalConfig,
  saveApprovalConfig,
  initRequestApprovalSteps,
  attachApprovalStepsToRequests,
};
