const pool = require("../config/db");
const {
  sendNewLeaveNotification,
  sendLeaveApprovedNotification,
  sendLeaveRejectedNotification,
  sendNextStepApprovalNotification,
} = require("../utils/emailService");
const { getSalaryEvaluation, upsertLateCount } = require("../utils/salaryEvaluation");
const { buildEvaluationExcelBuffer } = require("../utils/exportEvaluationExcel");
const {
  ensureApprovalTables,
  getApprovalConfig,
  saveApprovalConfig,
  initRequestApprovalSteps,
  attachApprovalStepsToRequests,
} = require("../utils/approvalWorkflow");
const { logAudit } = require("../utils/auditLogger");

async function syncUserLeaveBalance(userId, leaveTypeId, leaveYear) {
  try {
    await pool.query(
      `INSERT INTO leave_balances (user_id, leave_type_id, year, total_days, used_days)
       SELECT $1, $2, $3, lt.max_days_per_year, 0
       FROM leave_types lt WHERE lt.id = $2
       ON CONFLICT (user_id, leave_type_id, year) DO NOTHING`,
      [userId, leaveTypeId, leaveYear]
    );
    await pool.query(
      `UPDATE leave_balances
       SET used_days = COALESCE((
         SELECT SUM(lr.days_count)
         FROM leave_requests lr
         WHERE lr.user_id = $1
           AND lr.leave_type_id = $2
           AND lr.status = 'approved'
           AND EXTRACT(YEAR FROM lr.start_date) = $3
       ), 0)
       WHERE user_id = $1 AND leave_type_id = $2 AND year = $3`,
      [userId, leaveTypeId, leaveYear]
    );
  } catch (err) {
    console.error("syncUserLeaveBalance error:", err.message);
  }
}

async function getMyRequests(req, res) {
  try {
    const result = await pool.query(
      `SELECT lr.*, lr.days_count::float AS days_count, lt.name AS leave_type_name, u.full_name,
              approver.full_name AS approver_name
       FROM leave_requests lr
       JOIN leave_types lt ON lt.id = lr.leave_type_id
       JOIN users u ON u.id = lr.user_id
       LEFT JOIN users approver ON approver.id = lr.approved_by
       WHERE lr.user_id = $1
       ORDER BY lr.created_at DESC`,
      [req.user.id]
    );
    const enriched = await attachApprovalStepsToRequests(pool, result.rows);
    res.json(enriched);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "เกิดข้อผิดพลาดในระบบ" });
  }
}

/**
 * GET /leave-requests?status=&department_id=
 * admin/staff/ผู้ยืนยันในผัง 6 ขั้นตอน เห็นคำขอทั้งหมด, head เห็นคำขอในสาขาตัวเอง
 */
async function getAllRequests(req, res) {
  const { status, department_id } = req.query;
  const { id: myId, role, department_id: myDept } = req.user;

  try {
    await ensureApprovalTables(pool);

    // ตรวจสอบว่าผู้ใช้เป็นผู้ยืนยันในผัง 6 ขั้นตอนหรือไม่
    const assignedCheck = await pool.query(
      `SELECT COUNT(*) AS cnt FROM approval_steps_config WHERE approver_user_id = $1 AND is_active = 1`,
      [myId]
    );
    const isAssignedApprover = Number(assignedCheck.rows[0]?.cnt) > 0;

    if (!["head", "staff", "admin"].includes(role) && !isAssignedApprover) {
      return res.status(403).json({ message: "ไม่มีสิทธิ์เข้าถึงข้อมูลนี้" });
    }

    const conditions = [];
    const values = [];

    if (status) {
      values.push(status);
      conditions.push(`lr.status = $${values.length}`);
    }

    if (department_id) {
      values.push(department_id);
      conditions.push(`u.department_id = $${values.length}`);
    } else if (role === "head" && !isAssignedApprover) {
      if (myDept) {
        values.push(myDept);
        conditions.push(`u.department_id = $${values.length}`);
      }
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

    const result = await pool.query(
      `SELECT lr.*, lr.days_count::float AS days_count, lt.name AS leave_type_name, 
              u.full_name, u.employee_code, u.position, u.department_id, u.profile_image,
              d.name AS department_name,
              approver.full_name AS approver_name
       FROM leave_requests lr
       JOIN leave_types lt ON lt.id = lr.leave_type_id
       JOIN users u ON u.id = lr.user_id
       LEFT JOIN departments d ON d.id = u.department_id
       LEFT JOIN users approver ON approver.id = lr.approved_by
       ${whereClause}
       ORDER BY lr.created_at DESC`,
      values
    );
    const enriched = await attachApprovalStepsToRequests(pool, result.rows);
    res.json(enriched);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "เกิดข้อผิดพลาดในระบบ" });
  }
}

async function create(req, res) {
  const { leave_type_id, start_date, end_date, days_count, reason, attachment_url } = req.body;

  if (!leave_type_id || !start_date || !end_date || !days_count) {
    return res.status(400).json({ message: "กรุณาระบุประเภทการลา วันที่ และจำนวนวันให้ครบถ้วน" });
  }

  if (Number(days_count) <= 0 || String(end_date) < String(start_date)) {
    return res.status(400).json({ message: "ช่วงวันที่ลาไม่ถูกต้อง (วันสิ้นสุดต้องไม่ก่อนวันเริ่มต้น)" });
  }

  try {
    // ตรวจสอบวันลาซ้ำซ้อนกับคำขอที่รออนุมัติหรืออนุมัติแล้ว
    const overlapRes = await pool.query(
      `SELECT id, start_date, end_date, status
       FROM leave_requests
       WHERE user_id = $1
         AND status IN ('pending', 'approved')
         AND start_date <= $2
         AND end_date >= $3
       LIMIT 1`,
      [req.user.id, end_date, start_date]
    );
    if (overlapRes.rows.length > 0) {
      return res.status(400).json({
        message: "คุณมีคำขอลางานในช่วงวันที่ซ้ำซ้อนกันอยู่แล้ว (กรุณาตรวจสอบประวัติการลาหรือยกเลิกคำขอเดิมก่อน)",
      });
    }
    const result = await pool.query(
      `INSERT INTO leave_requests (user_id, leave_type_id, start_date, end_date, days_count, reason, attachment_url, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7, 'pending')
       RETURNING *`,
      [req.user.id, leave_type_id, start_date, end_date, days_count, reason, attachment_url || null]
    );

    const leaveRequest = result.rows[0];

    // สร้างขั้นตอนการยืนยันตามผัง 6 ขั้นตอน (ต้องยืนยันครบทุกคนจึงจะอนุมัติ)
    await initRequestApprovalSteps(pool, leaveRequest.id, "pending");

    // ดึงชื่อผู้ยื่นลา และสังกัด
    const userRes = await pool.query("SELECT full_name, department_id FROM users WHERE id = $1", [req.user.id]);
    const senderName = userRes.rows[0]?.full_name || "บุคลากร";
    const userDept = userRes.rows[0]?.department_id;

    // 1. แจ้งเตือนในระบบ (In-App Notification) ให้ผู้ยืนยันในผังทุกคน + หัวหน้าสาขา + Admin
    await pool.query(
      `INSERT INTO notifications (user_id, type, message, related_id)
       SELECT DISTINCT id, 'leave_request', $1, $2
       FROM users 
       WHERE (role = 'head' AND department_id = $3)
          OR role = 'admin'
          OR id IN (SELECT approver_user_id FROM approval_steps_config WHERE is_active = 1 AND approver_user_id IS NOT NULL)`,
      [`มีคำขอลาใหม่จาก ${senderName} รอการยืนยันให้ครบทุกขั้นตอน`, leaveRequest.id, userDept]
    );

    // 2. ส่งอีเมลแจ้งเตือน (Email Notification) หาหัวหน้าสาขา และ Admin (เบื้องหลัง ไม่บล็อกหน้าเว็บ)
    (async () => {
      try {
        const ltRes = await pool.query("SELECT name FROM leave_types WHERE id = $1", [leave_type_id]);
        const leaveTypeName = ltRes.rows[0]?.name || "การลา";

        const approversRes = await pool.query(
          `SELECT DISTINCT email FROM users 
           WHERE (
             (role = 'head' AND department_id = $1)
             OR role = 'admin'
             OR id IN (SELECT approver_user_id FROM approval_steps_config WHERE is_active = 1 AND approver_user_id IS NOT NULL)
           )
             AND email IS NOT NULL`,
          [userDept]
        );
        const approverEmails = approversRes.rows.map(r => r.email).filter(Boolean);

        if (approverEmails.length > 0) {
          await sendNewLeaveNotification({
            to: approverEmails,
            applicantName: senderName,
            leaveType: leaveTypeName,
            startDate: start_date,
            endDate: end_date,
            daysCount: days_count,
            reason: reason || "-"
          });
        }
      } catch (emailErr) {
        console.error("[Email Notification Error - Create Leave]:", emailErr.message);
      }
    })();

    res.status(201).json(leaveRequest);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "เกิดข้อผิดพลาดในการบันทึกคำขอลา" });
  }
}

/**
 * GET /leave-requests/approval-config
 * ดึงผังผู้ยืนยัน 6 ขั้นตอน (ตามแบบฟอร์ม มกส.)
 */
async function getApprovalStepsConfig(req, res) {
  try {
    const config = await getApprovalConfig(pool);
    res.json(config);
  } catch (err) {
    console.error("getApprovalStepsConfig error:", err);
    res.status(500).json({ message: "เกิดข้อผิดพลาดในการดึงผังผู้ยืนยัน" });
  }
}

/**
 * PUT /leave-requests/approval-config
 * อัปเดตผังผู้ยืนยัน 6 ขั้นตอน (เฉพาะ Admin และ Staff ในหน้าสิทธิ์ผู้จัดการ)
 */
async function updateApprovalStepsConfig(req, res) {
  const { steps } = req.body;
  if (!Array.isArray(steps) || steps.length === 0) {
    return res.status(400).json({ message: "ข้อมูลผังผู้ยืนยันไม่ถูกต้อง" });
  }

  const activeCount = steps.filter((s) => s.is_active !== false && s.is_active !== 0).length;
  if (activeCount === 0) {
    return res.status(400).json({ message: "ต้องเปิดใช้งานอย่างน้อย 1 ขั้นตอนในการยืนยัน" });
  }

  try {
    const updated = await saveApprovalConfig(pool, steps);
    await logAudit(pool, {
      actor: req.user,
      action: "UPDATE_APPROVAL_CONFIG",
      targetType: "approval_config",
      details: `อัปเดตผังผู้ยืนยัน 6 ขั้นตอน (เปิดใช้งาน ${activeCount}/${updated.length} ขั้นตอน)`,
    });
    res.json({ message: "บันทึกผังผู้ยืนยันคำขอลาเรียบร้อยแล้ว", steps: updated });
  } catch (err) {
    console.error("updateApprovalStepsConfig error:", err);
    res.status(500).json({ message: "เกิดข้อผิดพลาดในการบันทึกผังผู้ยืนยัน" });
  }
}

/**
 * PATCH /leave-requests/:id/steps/:stepOrder
 * ยืนยันหรือปฏิเสธทีละขั้นตอน — กฎเข้มงวด: ต้องยืนยันครบทุกคน คำขอลาถึงจะอนุมัติ (ลาได้)
 */
async function actOnApprovalStep(req, res) {
  const leaveId = parseInt(req.params.id, 10);
  const stepOrder = parseInt(req.params.stepOrder, 10);
  const { action, comment } = req.body; // action: 'approved' | 'rejected'

  if (!["approved", "rejected"].includes(action)) {
    return res.status(400).json({ message: "การดำเนินการไม่ถูกต้อง (ต้องเป็น approved หรือ rejected)" });
  }

  try {
    await ensureApprovalTables(pool);

    const leaveRes = await pool.query(`SELECT * FROM leave_requests WHERE id = $1`, [leaveId]);
    if (leaveRes.rows.length === 0) {
      return res.status(404).json({ message: "ไม่พบคำขอลา" });
    }
    let leave = leaveRes.rows[0];

    await initRequestApprovalSteps(pool, leaveId, leave.status);

    const stepRes = await pool.query(
      `SELECT * FROM leave_request_approvals WHERE leave_request_id = $1 AND step_order = $2`,
      [leaveId, stepOrder]
    );
    if (stepRes.rows.length === 0) {
      return res.status(404).json({ message: "ไม่พบขั้นตอนการยืนยันนี้" });
    }
    const step = stepRes.rows[0];

    // ตรวจสอบสิทธิ์: ถ้าขั้นตอนนี้กำหนดผู้ยืนยันไว้เฉพาะเจาะจง ต้องเป็นคนนั้นกดยืนยันเองเท่านั้น!
    if (step.assigned_user_id && Number(step.assigned_user_id) !== Number(req.user.id)) {
      const assignedRes = await pool.query(`SELECT full_name FROM users WHERE id = $1`, [step.assigned_user_id]);
      const assignedName = assignedRes.rows[0]?.full_name || "ผู้ที่ได้รับมอบหมาย";
      return res.status(403).json({
        message: `ขั้นตอนนี้ (${step.step_title}) กำหนดให้ "${assignedName}" เป็นผู้กดยืนยันด้วยตนเองเท่านั้น`,
      });
    }
    if (!step.assigned_user_id && !["admin", "staff", "head"].includes(req.user.role)) {
      return res.status(403).json({ message: "คุณไม่มีสิทธิ์กดยืนยันในขั้นตอนนี้" });
    }

    const actorRes = await pool.query(`SELECT full_name, position FROM users WHERE id = $1`, [req.user.id]);
    const actorName = actorRes.rows[0]?.full_name || "ผู้ยืนยัน";
    const actorPos = actorRes.rows[0]?.position || "";

    await pool.query(
      `UPDATE leave_request_approvals
       SET status = $1, acted_by = $2, acted_by_name = $3, acted_by_position = $4, comment = $5, acted_at = NOW()
       WHERE leave_request_id = $6 AND step_order = $7`,
      [action, req.user.id, actorName, actorPos, comment || null, leaveId, stepOrder]
    );

    const allStepsRes = await pool.query(
      `SELECT * FROM leave_request_approvals WHERE leave_request_id = $1 ORDER BY step_order ASC`,
      [leaveId]
    );
    const allSteps = allStepsRes.rows;
    const totalSteps = allSteps.length;
    const approvedCount = allSteps.filter((s) => s.status === "approved").length;
    const leaveYear = new Date(leave.start_date).getFullYear();

    if (action === "rejected") {
      // หากมีผู้ยืนยันคนใดคนหนึ่งปฏิเสธ -> คำขอไม่ผ่านอนุมัติทันที (ไม่สามารถลาได้)
      const rejRes = await pool.query(
        `UPDATE leave_requests
         SET status = 'rejected', approved_by = $1, approved_at = NOW(), reject_reason = $2
         WHERE id = $3
         RETURNING *`,
        [req.user.id, comment || `ไม่อนุมัติในขั้นตอน ${step.step_title}`, leaveId]
      );
      leave = rejRes.rows[0];
      await syncUserLeaveBalance(leave.user_id, leave.leave_type_id, leaveYear);

      await pool.query(
        `INSERT INTO notifications (user_id, type, message, related_id)
         VALUES ($1, 'leave_result', $2, $3)`,
        [
          leave.user_id,
          `คำขอลาไม่ได้รับการอนุมัติโดย ${actorName} (${step.step_title})${comment ? `: ${comment}` : ""}`,
          leave.id,
        ]
      );

      (async () => {
        try {
          const appRes = await pool.query(
            `SELECT u.email, u.full_name, lt.name AS leave_type_name
             FROM users u JOIN leave_types lt ON lt.id = $2 WHERE u.id = $1`,
            [leave.user_id, leave.leave_type_id]
          );
          const applicant = appRes.rows[0];
          if (applicant?.email) {
            await sendLeaveRejectedNotification({
              to: applicant.email,
              applicantName: applicant.full_name,
              approverName: `${actorName} (${step.step_title})`,
              leaveType: applicant.leave_type_name,
              startDate: leave.start_date,
              endDate: leave.end_date,
              daysCount: leave.days_count,
              reason: comment || "ไม่อนุมัติ",
            });
          }
        } catch (emailErr) {
          console.error("[Email Error - Step Reject]:", emailErr.message);
        }
      })();

      const [enriched] = await attachApprovalStepsToRequests(pool, [leave]);
      await logAudit(pool, {
        actor: req.user,
        action: "REJECT_STEP",
        targetType: "leave_request",
        targetId: leaveId,
        details: `ไม่อนุมัติคำขอลา #${leaveId} ในขั้นตอนที่ ${stepOrder} (${step.step_title})${comment ? ` — ${comment}` : ""}`,
      });
      return res.json({
        message: `บันทึกผลการไม่อนุมัติในขั้นตอน "${step.step_title}" เรียบร้อยแล้ว`,
        leave: enriched,
      });
    }

    // กรณี action === 'approved'
    if (approvedCount === totalSteps && totalSteps > 0) {
      // ยืนยันครบ 100% ทุกคนแล้ว -> อนุมัติคำขอลาได้!
      const appUpdate = await pool.query(
        `UPDATE leave_requests
         SET status = 'approved', approved_by = $1, approved_at = NOW(), reject_reason = NULL
         WHERE id = $2
         RETURNING *`,
        [req.user.id, leaveId]
      );
      leave = appUpdate.rows[0];
      await syncUserLeaveBalance(leave.user_id, leave.leave_type_id, leaveYear);

      await pool.query(
        `INSERT INTO notifications (user_id, type, message, related_id)
         VALUES ($1, 'leave_result', $2, $3)`,
        [
          leave.user_id,
          `คำขอลาของคุณได้รับการยืนยันครบทุกขั้นตอน (${approvedCount}/${totalSteps} คน) และอนุมัติเรียบร้อยแล้ว!`,
          leave.id,
        ]
      );

      (async () => {
        try {
          const appRes = await pool.query(
            `SELECT u.email, u.full_name, lt.name AS leave_type_name
             FROM users u JOIN leave_types lt ON lt.id = $2 WHERE u.id = $1`,
            [leave.user_id, leave.leave_type_id]
          );
          const applicant = appRes.rows[0];
          if (applicant?.email) {
            await sendLeaveApprovedNotification({
              to: applicant.email,
              applicantName: applicant.full_name,
              approverName: `ครบทุกขั้นตอน (${approvedCount}/${totalSteps} คน) — ล่าสุดโดย ${actorName}`,
              leaveType: applicant.leave_type_name,
              startDate: leave.start_date,
              endDate: leave.end_date,
              daysCount: leave.days_count,
            });
          }
        } catch (emailErr) {
          console.error("[Email Error - Final Approve]:", emailErr.message);
        }
      })();

      await logAudit(pool, {
        actor: req.user,
        action: "APPROVE_STEP",
        targetType: "leave_request",
        targetId: leaveId,
        details: `ยืนยันขั้นที่ ${stepOrder} (${step.step_title}) ครบ ${approvedCount}/${totalSteps} คน — คำขอลา #${leaveId} อนุมัติสมบูรณ์`,
      });

      const [enriched] = await attachApprovalStepsToRequests(pool, [leave]);
      return res.json({
        message: `ยืนยันครบทุกขั้นตอนแล้ว (${approvedCount}/${totalSteps} คน) — คำขอลาได้รับการอนุมัติสมบูรณ์!`,
        leave: enriched,
      });
    }

    // ยังยืนยันไม่ครบทุกคน -> คงสถานะเป็น pending (ยังไม่สามารถลาได้!)
    await pool.query(
      `UPDATE leave_requests SET status = 'pending' WHERE id = $1`,
      [leaveId]
    );
    await pool.query(
      `INSERT INTO notifications (user_id, type, message, related_id)
       VALUES ($1, 'leave_result', $2, $3)`,
      [
        leave.user_id,
        `${actorName} ยืนยันขั้นที่ ${stepOrder} (${step.step_title}) แล้ว — ยืนยันแล้ว ${approvedCount}/${totalSteps} คน (รอให้ครบทุกคนจึงจะอนุมัติ)`,
        leave.id,
      ]
    );

    // แจ้งเตือนผู้ยืนยันลำดับถัดไปอัตโนมัติ (ทั้ง In-App Notification และอีเมล)
    const nextPendingStep = allSteps.find((s) => s.status === "pending");
    if (nextPendingStep && nextPendingStep.assigned_user_id) {
      try {
        const appInfoRes = await pool.query(
          `SELECT u.full_name AS applicant_name, lt.name AS leave_type_name
           FROM users u JOIN leave_types lt ON lt.id = $2 WHERE u.id = $1`,
          [leave.user_id, leave.leave_type_id]
        );
        const applicantName = appInfoRes.rows[0]?.applicant_name || "บุคลากร";
        const leaveTypeName = appInfoRes.rows[0]?.leave_type_name || "การลา";

        await pool.query(
          `INSERT INTO notifications (user_id, type, message, related_id)
           VALUES ($1, 'leave_request', $2, $3)`,
          [
            nextPendingStep.assigned_user_id,
            `ถึงคิวของคุณกดยืนยันขั้นที่ ${nextPendingStep.step_order} (${nextPendingStep.step_title}) สำหรับคำขอลาของ ${applicantName} — ยืนยันแล้ว ${approvedCount}/${totalSteps} คน`,
            leave.id,
          ]
        );

        // ส่งอีเมลหาผู้ยืนยันคนถัดไปแบบเบื้องหลัง
        (async () => {
          try {
            const nextUserRes = await pool.query(
              `SELECT full_name, email FROM users WHERE id = $1 AND email IS NOT NULL`,
              [nextPendingStep.assigned_user_id]
            );
            const nextUser = nextUserRes.rows[0];
            if (nextUser?.email) {
              await sendNextStepApprovalNotification({
                to: nextUser.email,
                nextApproverName: nextUser.full_name,
                nextStepOrder: nextPendingStep.step_order,
                nextStepTitle: nextPendingStep.step_title,
                prevApproverName: actorName,
                prevStepTitle: step.step_title,
                applicantName,
                leaveType: leaveTypeName,
                startDate: leave.start_date,
                endDate: leave.end_date,
                daysCount: leave.days_count,
                approvedCount,
                totalSteps,
              });
            }
          } catch (nextMailErr) {
            console.error("[Email Error - Next Step Approver]:", nextMailErr.message);
          }
        })();
      } catch (nextNotifErr) {
        console.error("Next approver notification warning:", nextNotifErr.message);
      }
    }

    await logAudit(pool, {
      actor: req.user,
      action: "APPROVE_STEP",
      targetType: "leave_request",
      targetId: leaveId,
      details: `ยืนยันขั้นที่ ${stepOrder} (${step.step_title}) คำขอลา #${leaveId} (${approvedCount}/${totalSteps} คน)${comment ? ` — ${comment}` : ""}`,
    });

    const [enriched] = await attachApprovalStepsToRequests(pool, [{ ...leave, status: "pending" }]);
    return res.json({
      message: `บันทึกการยืนยันขั้นตอน "${step.step_title}" แล้ว (${approvedCount}/${totalSteps} คน) — ระบบแจ้งเตือนผู้ยืนยันลำดับถัดไปเรียบร้อย`,
      leave: enriched,
    });
  } catch (err) {
    console.error("actOnApprovalStep error:", err);
    res.status(500).json({ message: "เกิดข้อผิดพลาดในการบันทึกการยืนยัน" });
  }
}

async function approve(req, res) {
  try {
    const leaveId = parseInt(req.params.id, 10);
    await ensureApprovalTables(pool);
    const leaveRes = await pool.query(`SELECT * FROM leave_requests WHERE id = $1`, [leaveId]);
    if (leaveRes.rows.length === 0) {
      return res.status(404).json({ message: "ไม่พบคำขอลา" });
    }
    await initRequestApprovalSteps(pool, leaveId, leaveRes.rows[0].status);

    // หาขั้นตอนที่ผู้ใช้ปัจจุบันได้รับมอบหมายและยังรอการยืนยันอยู่
    const myPending = await pool.query(
      `SELECT step_order FROM leave_request_approvals
       WHERE leave_request_id = $1 AND status = 'pending'
         AND (assigned_user_id = $2 OR (assigned_user_id IS NULL AND $3 IN ('admin', 'staff', 'head')))
       ORDER BY step_order ASC LIMIT 1`,
      [leaveId, req.user.id, req.user.role]
    );

    if (myPending.rows.length > 0) {
      req.params.stepOrder = String(myPending.rows[0].step_order);
      req.body = { action: "approved", comment: req.body?.comment || "" };
      return actOnApprovalStep(req, res);
    }

    // ถ้าไม่มีขั้นตอนที่มอบหมายให้ผู้ใช้นี้ ให้แจ้งชัดเจน (ไม่ปล่อยข้ามขั้นตอน!)
    const remainingRes = await pool.query(
      `SELECT a.step_order, a.step_title, u.full_name AS assigned_name
       FROM leave_request_approvals a
       LEFT JOIN users u ON u.id = a.assigned_user_id
       WHERE a.leave_request_id = $1 AND a.status = 'pending'
       ORDER BY a.step_order ASC`,
      [leaveId]
    );

    if (remainingRes.rows.length === 0) {
      return res.json(leaveRes.rows[0]);
    }

    const waitingNames = remainingRes.rows
      .map((r) => `${r.step_title} (${r.assigned_name || "ยังไม่กำหนดผู้ยืนยัน"})`)
      .join(", ");

    return res.status(403).json({
      message: `ไม่สามารถอนุมัติข้ามขั้นตอนได้ — ต้องรอผู้ยืนยันต่อไปนี้กดยืนยันให้ครบทุกคน: ${waitingNames}`,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "เกิดข้อผิดพลาดในระบบ" });
  }
}

async function reject(req, res) {
  const { reason } = req.body;

  try {
    const leaveId = parseInt(req.params.id, 10);
    await ensureApprovalTables(pool);
    const existingRes = await pool.query(`SELECT * FROM leave_requests WHERE id = $1`, [leaveId]);
    if (existingRes.rows.length === 0) {
      return res.status(404).json({ message: "ไม่พบคำขอลา" });
    }
    await initRequestApprovalSteps(pool, leaveId, existingRes.rows[0].status);

    // ถ้ามีขั้นตอนที่มอบหมายให้ผู้ใช้ปัจจุบัน ให้ปฏิเสธผ่านขั้นตอนนั้นเลย (บันทึกชื่อผู้ไม่อนุมัติในขั้นตอน)
    const myPending = await pool.query(
      `SELECT step_order FROM leave_request_approvals
       WHERE leave_request_id = $1 AND status = 'pending'
         AND (assigned_user_id = $2 OR (assigned_user_id IS NULL AND $3 IN ('admin', 'staff', 'head')))
       ORDER BY step_order ASC LIMIT 1`,
      [leaveId, req.user.id, req.user.role]
    );
    if (myPending.rows.length > 0) {
      req.params.stepOrder = String(myPending.rows[0].step_order);
      req.body = { action: "rejected", comment: reason || "ไม่อนุมัติ" };
      return actOnApprovalStep(req, res);
    }

    const result = await pool.query(
      `UPDATE leave_requests
       SET status='rejected', approved_by=$1, approved_at=NOW(), reject_reason=$2
       WHERE id=$3
       RETURNING *`,
      [req.user.id, reason || "ไม่อนุมัติ", leaveId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: "ไม่พบคำขอลา" });
    }

    const leave = result.rows[0];

    // ดึงชื่อผู้พิจารณา
    const rejecterRes = await pool.query("SELECT full_name FROM users WHERE id = $1", [req.user.id]);
    const approverName = rejecterRes.rows[0]?.full_name || "ผู้มีอำนาจพิจารณา";

    // 1. แจ้งเตือนในระบบ (In-App Notification) แก่ผู้ยื่นขอลา
    await pool.query(
      `INSERT INTO notifications (user_id, type, message, related_id)
       VALUES ($1, 'leave_result', $2, $3)`,
      [
        leave.user_id,
        `คำขอลาของคุณไม่ได้รับการอนุมัติ ${reason ? `(เหตุผล: ${reason})` : ""}`,
        leave.id,
      ]
    );

    // 2. ส่งอีเมลแจ้งผลการไม่อนุมัติ (Email Notification) แก่ผู้ยื่นขอลา (เบื้องหลัง)
    (async () => {
      try {
        const appRes = await pool.query(
          `SELECT u.email, u.full_name, lt.name AS leave_type_name
           FROM users u
           JOIN leave_types lt ON lt.id = $2
           WHERE u.id = $1`,
          [leave.user_id, leave.leave_type_id]
        );
        const applicant = appRes.rows[0];

        if (applicant?.email) {
          await sendLeaveRejectedNotification({
            to: applicant.email,
            applicantName: applicant.full_name,
            approverName,
            leaveType: applicant.leave_type_name,
            startDate: leave.start_date,
            endDate: leave.end_date,
            daysCount: leave.days_count,
            reason: reason || "ไม่อนุมัติ"
          });
        }
      } catch (emailErr) {
        console.error("[Email Notification Error - Reject Leave]:", emailErr.message);
      }
    })();

    res.json(leave);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "เกิดข้อผิดพลาดในระบบ" });
  }
}

async function getBalance(req, res) {
  const userId = req.params.userId || req.user.id;
  const year = req.query.year ? parseInt(req.query.year) : new Date().getFullYear();

  if (String(userId) !== String(req.user.id) && req.user.role === "lecturer") {
    return res.status(403).json({ message: "ไม่มีสิทธิ์ดูวันลาคงเหลือของบุคลากรท่านอื่น" });
  }

  try {
    // 1. ตรวจสอบและ Auto-seed leave_balances หากยังไม่มีสำหรับปีนี้
    await pool.query(
      `INSERT INTO leave_balances (user_id, leave_type_id, year, total_days, used_days)
       SELECT $1, lt.id, $2, lt.max_days_per_year, 0
       FROM leave_types lt
       ON CONFLICT (user_id, leave_type_id, year) DO NOTHING`,
      [userId, year]
    );

    // 2. ดึงข้อมูลยอดวันลาพร้อมชื่อประเภท (คำนวณวันลาที่ใช้จริงจากคำขอที่อนุมัติแบบเรียลไทม์)
    const result = await pool.query(
      `SELECT lb.id, lb.user_id, lb.leave_type_id, lb.year, 
              lb.total_days::float AS total_days, 
              COALESCE((
                SELECT SUM(lr.days_count) 
                FROM leave_requests lr 
                WHERE lr.user_id = lb.user_id 
                  AND lr.leave_type_id = lb.leave_type_id 
                  AND lr.status = 'approved'
                  AND EXTRACT(YEAR FROM lr.start_date) = lb.year
              ), 0)::float AS used_days,
              (lb.total_days - COALESCE((
                SELECT SUM(lr.days_count) 
                FROM leave_requests lr 
                WHERE lr.user_id = lb.user_id 
                  AND lr.leave_type_id = lb.leave_type_id 
                  AND lr.status = 'approved'
                  AND EXTRACT(YEAR FROM lr.start_date) = lb.year
              ), 0))::float AS remaining_days,
              lt.name AS leave_type_name, lt.max_days_per_year
       FROM leave_balances lb
       JOIN leave_types lt ON lt.id = lb.leave_type_id
       WHERE lb.user_id = $1 AND lb.year = $2
       ORDER BY lt.id ASC`,
      [userId, year]
    );

    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "เกิดข้อผิดพลาดในการดึงยอดวันลาคงเหลือ" });
  }
}

/**
 * GET /leave-requests/calendar?month=&year=&department_id=&date=
 */
async function getCalendar(req, res) {
  const { month, year, department_id, date } = req.query;

  const conditions = ["lr.status = 'approved'"];
  const values = [];

  if (date) {
    values.push(date);
    conditions.push(
      `(lr.start_date <= $${values.length}::date AND lr.end_date >= $${values.length}::date)`
    );
  } else if (month && month !== "all" && year) {
    const yNum = parseInt(year, 10);
    const mNum = parseInt(month, 10);
    const lastDay = new Date(yNum, mNum, 0).getDate();
    const monthStart = `${yNum}-${String(mNum).padStart(2, "0")}-01`;
    const monthEnd = `${yNum}-${String(mNum).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
    values.push(monthEnd, monthStart);
    conditions.push(
      `(lr.start_date <= $${values.length - 1}::date AND lr.end_date >= $${values.length}::date)`
    );
  } else if (year) {
    values.push(parseInt(year, 10));
    conditions.push(
      `(EXTRACT(YEAR FROM lr.start_date) = $${values.length} OR EXTRACT(YEAR FROM lr.end_date) = $${values.length})`
    );
  }

  if (department_id) {
    values.push(department_id);
    conditions.push(`u.department_id = $${values.length}`);
  }

  try {
    const result = await pool.query(
      `SELECT lr.id, 
              TO_CHAR(lr.start_date, 'YYYY-MM-DD') AS start_date, 
              TO_CHAR(lr.end_date, 'YYYY-MM-DD') AS end_date, 
              lr.days_count::float AS days_count, lr.reason,
              u.full_name, u.position, u.employee_code, u.profile_image,
              d.name AS department_name, lt.name AS leave_type_name
       FROM leave_requests lr
       JOIN users u ON u.id = lr.user_id
       LEFT JOIN departments d ON d.id = u.department_id
       JOIN leave_types lt ON lt.id = lr.leave_type_id
       WHERE ${conditions.join(" AND ")}
       ORDER BY lr.start_date ASC`,
      values
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "เกิดข้อผิดพลาดในระบบ" });
  }
}

/**
 * อัปเดตหรือเพิ่มยอดวันลา (Admin / Staff / Head)
 */
async function updateBalance(req, res) {
  const userId = req.params.userId || req.user.id;
  const { year, leave_type_id, total_days, add_days, balances } = req.body;
  const targetYear = year ? parseInt(year) : new Date().getFullYear();

  try {
    // 1. กรณีส่งแบบรายตัว (เช่น เพิ่มวันลารายการเดียว)
    if (leave_type_id) {
      if (add_days !== undefined) {
        await pool.query(
          `INSERT INTO leave_balances (user_id, leave_type_id, year, total_days, used_days)
           VALUES ($1, $2, $3, $4, 0)
           ON CONFLICT (user_id, leave_type_id, year)
           DO UPDATE SET total_days = leave_balances.total_days + $4`,
          [userId, leave_type_id, targetYear, Number(add_days)]
        );
      } else if (total_days !== undefined) {
        await pool.query(
          `INSERT INTO leave_balances (user_id, leave_type_id, year, total_days, used_days)
           VALUES ($1, $2, $3, $4, 0)
           ON CONFLICT (user_id, leave_type_id, year)
           DO UPDATE SET total_days = $4`,
          [userId, leave_type_id, targetYear, Number(total_days)]
        );
      }
      await logAudit(pool, {
        actor: req.user,
        action: "UPDATE_LEAVE_BALANCE",
        targetType: "leave_balance",
        targetId: userId,
        details: `ปรับวันลาของบุคลากร #${userId} ปี ${targetYear + 543} (ประเภท #${leave_type_id}: ${add_days !== undefined ? `+${add_days} วัน` : `ตั้งเป็น ${total_days} วัน`})`,
      });
      return res.json({ message: "อัปเดตสิทธิ์วันลาเรียบร้อยแล้ว" });
    }

    // 2. กรณีส่งแบบอาเรย์หลายรายการ
    if (balances && Array.isArray(balances)) {
      for (const item of balances) {
        if (item.leave_type_id && item.total_days !== undefined) {
          await pool.query(
            `INSERT INTO leave_balances (user_id, leave_type_id, year, total_days, used_days)
             VALUES ($1, $2, $3, $4, 0)
             ON CONFLICT (user_id, leave_type_id, year)
             DO UPDATE SET total_days = $4`,
            [userId, item.leave_type_id, targetYear, Number(item.total_days)]
          );
        }
      }
      await logAudit(pool, {
        actor: req.user,
        action: "UPDATE_LEAVE_BALANCE",
        targetType: "leave_balance",
        targetId: userId,
        details: `ปรับยอดวันลาทั้งหมดของบุคลากร #${userId} ประจำปี ${targetYear + 543}`,
      });
      return res.json({ message: "อัปเดตสิทธิ์วันลาเรียบร้อยแล้ว" });
    }

    return res.status(400).json({ message: "ข้อมูลวันลาไม่ถูกต้อง" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "เกิดข้อผิดพลาดในการอัปเดตสิทธิ์วันลา" });
  }
}

/**
 * GET /leave-balances/evaluation/me หรือ /leave-balances/evaluation/:userId
 * ดึงสถิติเกณฑ์ประเมินเลื่อนขั้นเงินเดือน (รอบ 6 เดือน ในปีงบประมาณ 1 ต.ค. - 30 ก.ย.)
 */
async function getEvaluation(req, res) {
  const userId = req.params.userId || req.user.id;
  const fiscalYear = req.query.fiscal_year ? parseInt(req.query.fiscal_year, 10) : null;

  if (String(userId) !== String(req.user.id) && req.user.role === "lecturer") {
    return res.status(403).json({ message: "ไม่มีสิทธิ์เข้าถึงข้อมูลบุคลากรท่านอื่น" });
  }

  try {
    const data = await getSalaryEvaluation(pool, userId, fiscalYear);
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "เกิดข้อผิดพลาดในการดึงข้อมูลเกณฑ์ประเมินเงินเดือน" });
  }
}

/**
 * PUT /leave-balances/evaluation/:userId/late
 * บันทึก/ปรับจำนวนครั้งการมาสายในรอบประเมินเงินเดือน (สำหรับ Admin / Staff / Head)
 */
async function updateLateCount(req, res) {
  const userId = req.params.userId || req.user.id;
  const { fiscal_year, round, late_count } = req.body;

  if (!["admin", "staff", "head"].includes(req.user.role)) {
    return res.status(403).json({ message: "เฉพาะผู้ดูแลระบบ เจ้าหน้าที่ หรือหัวหน้าสาขาเท่านั้นที่บันทึกการมาสายได้" });
  }

  try {
    const updated = await upsertLateCount(pool, userId, fiscal_year, round, late_count);
    res.json({ message: "บันทึกจำนวนครั้งการมาสายเรียบร้อยแล้ว", evaluation: updated });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "เกิดข้อผิดพลาดในการบันทึกจำนวนครั้งการมาสาย" });
  }
}

/**
 * GET /leave-balances/evaluation-report/excel?fiscal_year=&round=&scope=all|me&department_id=
 * ส่งออกไฟล์ Excel (.xlsx) แบบสรุปและรายงานสถิติ การขาด ลา มาสาย ตามรอบการประเมินผลการปฏิบัติงาน
 */
async function exportEvaluationExcel(req, res) {
  const { fiscal_year, round, scope = "all", department_id } = req.query;

  try {
    const meRes = await pool.query("SELECT id, full_name, role, department_id FROM users WHERE id = $1", [
      req.user.id,
    ]);
    const meUser = meRes.rows[0] || req.user;

    const { buffer, filename } = await buildEvaluationExcelBuffer(pool, {
      fiscalYear: fiscal_year,
      round,
      scope,
      requestUser: meUser,
      departmentId: department_id || null,
    });

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="leave_evaluation_report.xlsx"; filename*=UTF-8''${encodeURIComponent(filename)}`
    );
    res.send(Buffer.from(buffer));
  } catch (err) {
    console.error("Export evaluation excel error:", err);
    res.status(500).json({ message: "เกิดข้อผิดพลาดในการสร้างไฟล์รายงาน Excel" });
  }
}

/**
 * PATCH /leave-requests/:id/status
 * อัปเดตสถานะคำขอลา (pending / approved / rejected) พร้อมซิงค์วันลาและแจ้งเตือนผู้ยื่นคำขอ
 */
async function updateStatus(req, res) {
  const { status, note } = req.body;
  const allowedStatuses = ["pending", "approved", "rejected"];

  if (!allowedStatuses.includes(status)) {
    return res.status(400).json({ message: "สถานะไม่ถูกต้อง (ต้องเป็น pending, approved หรือ rejected)" });
  }

  try {
    await ensureApprovalTables(pool);
    const leaveId = parseInt(req.params.id, 10);

    // ล็อกกฎเข้มงวด: ห้ามบังคับเปลี่ยนเป็น 'approved' หากผู้ยืนยันยังกดยืนยันไม่ครบทุกคน!
    if (status === "approved") {
      await initRequestApprovalSteps(pool, leaveId, "pending");
      const stepRows = await pool.query(
        `SELECT status FROM leave_request_approvals WHERE leave_request_id = $1`,
        [leaveId]
      );
      const totalSteps = stepRows.rows.length;
      const approvedCount = stepRows.rows.filter((r) => r.status === "approved").length;
      if (totalSteps > 0 && approvedCount < totalSteps) {
        return res.status(400).json({
          message: `ไม่สามารถอนุมัติได้ เนื่องจากผู้ยืนยันยังกดยืนยันไม่ครบทุกคน (ยืนยันแล้ว ${approvedCount}/${totalSteps} คน) — ต้องกดยืนยันครบทุกคนจึงจะสามารถลาได้`,
        });
      }
    }

    let result;
    if (status === "pending") {
      result = await pool.query(
        `UPDATE leave_requests
         SET status = 'pending', approved_by = NULL, approved_at = NULL, reject_reason = $1
         WHERE id = $2
         RETURNING *`,
        [note || null, leaveId]
      );
      // รีเซ็ตขั้นตอนการยืนยันทั้งหมดกลับเป็นรอยืนยัน
      await pool.query(
        `UPDATE leave_request_approvals
         SET status = 'pending', acted_by = NULL, acted_by_name = NULL, acted_by_position = NULL, comment = NULL, acted_at = NULL
         WHERE leave_request_id = $1`,
        [leaveId]
      );
    } else if (status === "approved") {
      result = await pool.query(
        `UPDATE leave_requests
         SET status = 'approved', approved_by = $1, approved_at = NOW(), reject_reason = $2
         WHERE id = $3
         RETURNING *`,
        [req.user.id, note || null, req.params.id]
      );
    } else {
      result = await pool.query(
        `UPDATE leave_requests
         SET status = 'rejected', approved_by = $1, approved_at = NOW(), reject_reason = $2
         WHERE id = $3
         RETURNING *`,
        [req.user.id, note || "ไม่อนุมัติ", leaveId]
      );
      // ซิงก์สถานะไม่อนุมัติลงในขั้นตอนการยืนยันที่รออยู่
      try {
        const actorRes = await pool.query("SELECT full_name, position FROM users WHERE id = $1", [req.user.id]);
        const actorName = actorRes.rows[0]?.full_name || "ผู้ดูแลระบบ";
        const actorPos = actorRes.rows[0]?.position || "";
        const pendingStep = await pool.query(
          `SELECT step_order FROM leave_request_approvals
           WHERE leave_request_id = $1 AND status = 'pending'
           ORDER BY CASE WHEN assigned_user_id = $2 THEN 0 ELSE 1 END, step_order ASC
           LIMIT 1`,
          [leaveId, req.user.id]
        );
        if (pendingStep.rows.length > 0) {
          await pool.query(
            `UPDATE leave_request_approvals
             SET status = 'rejected', acted_by = $1, acted_by_name = $2, acted_by_position = $3, comment = $4, acted_at = NOW()
             WHERE leave_request_id = $5 AND step_order = $6`,
            [req.user.id, actorName, actorPos, note || "ไม่อนุมัติ", leaveId, pendingStep.rows[0].step_order]
          );
        }
      } catch (e) {}
    }

    if (result.rows.length === 0) {
      return res.status(404).json({ message: "ไม่พบคำขอลา" });
    }

    const leave = result.rows[0];
    const leaveYear = new Date(leave.start_date).getFullYear();

    // ซิงค์ยอดวันลาที่ใช้จริงใน leave_balances อัตโนมัติ (ทั้งกรณีอนุมัติและย้อนสถานะกลับ)
    try {
      await pool.query(
        `INSERT INTO leave_balances (user_id, leave_type_id, year, total_days, used_days)
         SELECT $1, $2, $3, lt.max_days_per_year, 0
         FROM leave_types lt WHERE lt.id = $2
         ON CONFLICT (user_id, leave_type_id, year) DO NOTHING`,
        [leave.user_id, leave.leave_type_id, leaveYear]
      );
      await pool.query(
        `UPDATE leave_balances
         SET used_days = COALESCE((
           SELECT SUM(lr.days_count)
           FROM leave_requests lr
           WHERE lr.user_id = $1
             AND lr.leave_type_id = $2
             AND lr.status = 'approved'
             AND EXTRACT(YEAR FROM lr.start_date) = $3
         ), 0)
         WHERE user_id = $1 AND leave_type_id = $2 AND year = $3`,
        [leave.user_id, leave.leave_type_id, leaveYear]
      );
    } catch (syncErr) {
      console.error("Sync balance on status update:", syncErr.message);
    }

    // แจ้งเตือนผู้ยื่นคำขอลา
    const approverRes = await pool.query("SELECT full_name FROM users WHERE id = $1", [req.user.id]);
    const updaterName = approverRes.rows[0]?.full_name || "ผู้ดูแลระบบ";
    const statusLabelMap = {
      pending: "รอการอนุมัติ",
      approved: "อนุมัติแล้ว",
      rejected: "ไม่อนุมัติ",
    };

    await pool.query(
      `INSERT INTO notifications (user_id, type, message, related_id)
       VALUES ($1, 'leave_result', $2, $3)`,
      [
        leave.user_id,
        `อัปเดตสถานะคำขอลาเป็น "${statusLabelMap[status]}" โดย ${updaterName}${note ? ` (${note})` : ""}`,
        leave.id,
      ]
    );

    // ส่งอีเมลแจ้งผลเมื่ออัปเดตเป็นอนุมัติหรือไม่อนุมัติ (เบื้องหลัง ไม่บล็อกหน้าเว็บ)
    if (status === "approved" || status === "rejected") {
      (async () => {
        try {
          const appRes = await pool.query(
            `SELECT u.email, u.full_name, lt.name AS leave_type_name
             FROM users u
             JOIN leave_types lt ON lt.id = $2
             WHERE u.id = $1`,
            [leave.user_id, leave.leave_type_id]
          );
          const applicant = appRes.rows[0];
          if (applicant?.email) {
            if (status === "approved") {
              await sendLeaveApprovedNotification({
                to: applicant.email,
                applicantName: applicant.full_name,
                approverName: updaterName,
                leaveType: applicant.leave_type_name,
                startDate: leave.start_date,
                endDate: leave.end_date,
                daysCount: leave.days_count,
              });
            } else {
              await sendLeaveRejectedNotification({
                to: applicant.email,
                applicantName: applicant.full_name,
                approverName: updaterName,
                leaveType: applicant.leave_type_name,
                startDate: leave.start_date,
                endDate: leave.end_date,
                daysCount: leave.days_count,
                reason: note || "ไม่อนุมัติ",
              });
            }
          }
        } catch (emailErr) {
          console.error("[Email Notification Error - Update Status]:", emailErr.message);
        }
      })();
    }

    await logAudit(pool, {
      actor: req.user,
      action: "UPDATE_LEAVE_STATUS",
      targetType: "leave_request",
      targetId: leave.id,
      details: `อัปเดตสถานะคำขอลา #${leave.id} เป็น "${statusLabelMap[status]}"${note ? ` (${note})` : ""}`,
    });

    res.json({ message: "อัปเดตสถานะคำขอเรียบร้อยแล้ว", leave });
  } catch (err) {
    console.error("Update status error:", err);
    res.status(500).json({ message: "เกิดข้อผิดพลาดในการอัปเดตสถานะคำขอ" });
  }
}

/**
 * DELETE /leave-requests/:id/cancel
 * ยกเลิกคำขอลาของตนเอง (ทำได้เฉพาะคำขอที่ยังอยู่ในสถานะ pending เท่านั้น)
 */
async function cancelMyRequest(req, res) {
  const leaveId = parseInt(req.params.id, 10);
  try {
    await ensureApprovalTables(pool);
    const leaveRes = await pool.query(
      `SELECT lr.*, lt.name AS leave_type_name
       FROM leave_requests lr
       LEFT JOIN leave_types lt ON lt.id = lr.leave_type_id
       WHERE lr.id = $1`,
      [leaveId]
    );
    if (leaveRes.rows.length === 0) {
      return res.status(404).json({ message: "ไม่พบคำขอลางาน" });
    }
    const leave = leaveRes.rows[0];

    if (Number(leave.user_id) !== Number(req.user.id) && req.user.role !== "admin") {
      return res.status(403).json({ message: "คุณสามารถยกเลิกได้เฉพาะคำขอลาของตนเองเท่านั้น" });
    }

    if (leave.status !== "pending") {
      return res.status(400).json({
        message: "ไม่สามารถยกเลิกคำขอลาที่ได้รับการพิจารณาไปแล้วได้ (ยกเลิกได้เฉพาะคำขอที่รอการอนุมัติเท่านั้น)",
      });
    }

    await pool.query("DELETE FROM leave_request_approvals WHERE leave_request_id = $1", [leaveId]);
    await pool.query("DELETE FROM notifications WHERE related_id = $1", [leaveId]);
    await pool.query("DELETE FROM leave_requests WHERE id = $1", [leaveId]);

    await logAudit(pool, {
      actor: req.user,
      action: "CANCEL_LEAVE",
      targetType: "leave_request",
      targetId: leaveId,
      details: `ยกเลิกคำขอ${leave.leave_type_name || "ลา"} #${leaveId} (${Number(leave.days_count)} วัน)`,
    });

    res.json({ message: "ยกเลิกคำขอลางานเรียบร้อยแล้ว" });
  } catch (err) {
    console.error("cancelMyRequest error:", err);
    res.status(500).json({ message: "เกิดข้อผิดพลาดในการยกเลิกคำขอลา" });
  }
}

module.exports = {
  getMyRequests,
  getAllRequests,
  create,
  cancelMyRequest,
  approve,
  reject,
  updateStatus,
  getApprovalStepsConfig,
  updateApprovalStepsConfig,
  actOnApprovalStep,
  getBalance,
  getCalendar,
  updateBalance,
  getEvaluation,
  updateLateCount,
  exportEvaluationExcel,
};
