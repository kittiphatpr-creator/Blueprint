const pool = require("../config/db");
const {
  sendNewLeaveNotification,
  sendLeaveApprovedNotification,
  sendLeaveRejectedNotification,
} = require("../utils/emailService");
const { getSalaryEvaluation, upsertLateCount } = require("../utils/salaryEvaluation");
const { buildEvaluationExcelBuffer } = require("../utils/exportEvaluationExcel");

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
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "เกิดข้อผิดพลาดในระบบ" });
  }
}

/**
 * GET /leave-requests?status=&department_id=
 * head เห็นเฉพาะคำขอของคนในสาขาตัวเอง, staff/admin เห็นทั้งหมด
 */
async function getAllRequests(req, res) {
  const { status, department_id } = req.query;
  const { role, department_id: myDept } = req.user;

  const conditions = [];
  const values = [];

  if (status) {
    values.push(status);
    conditions.push(`lr.status = $${values.length}`);
  }

  if (department_id) {
    values.push(department_id);
    conditions.push(`u.department_id = $${values.length}`);
  } else if (role === "head") {
    if (myDept) {
      values.push(myDept);
      conditions.push(`u.department_id = $${values.length}`);
    }
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  try {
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
    res.json(result.rows);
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

  try {
    const result = await pool.query(
      `INSERT INTO leave_requests (user_id, leave_type_id, start_date, end_date, days_count, reason, attachment_url, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7, 'pending')
       RETURNING *`,
      [req.user.id, leave_type_id, start_date, end_date, days_count, reason, attachment_url || null]
    );

    const leaveRequest = result.rows[0];

    // ดึงชื่อผู้ยื่นลา และสังกัด
    const userRes = await pool.query("SELECT full_name, department_id FROM users WHERE id = $1", [req.user.id]);
    const senderName = userRes.rows[0]?.full_name || "บุคลากร";
    const userDept = userRes.rows[0]?.department_id;

    // 1. แจ้งเตือนในระบบ (In-App Notification) ให้หัวหน้าสาขา และ Admin
    await pool.query(
      `INSERT INTO notifications (user_id, type, message, related_id)
       SELECT id, 'leave_request', $1, $2
       FROM users 
       WHERE (role = 'head' AND department_id = $3) OR role = 'admin'`,
      [`มีคำขอลาใหม่จาก ${senderName} รอการพิจารณาอนุมัติ`, leaveRequest.id, userDept]
    );

    // 2. ส่งอีเมลแจ้งเตือน (Email Notification) หาหัวหน้าสาขา และ Admin (เบื้องหลัง ไม่บล็อกหน้าเว็บ)
    (async () => {
      try {
        const ltRes = await pool.query("SELECT name FROM leave_types WHERE id = $1", [leave_type_id]);
        const leaveTypeName = ltRes.rows[0]?.name || "การลา";

        const approversRes = await pool.query(
          `SELECT email FROM users 
           WHERE ((role = 'head' AND department_id = $1) OR role = 'admin') 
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

async function approve(req, res) {
  try {
    const result = await pool.query(
      `UPDATE leave_requests
       SET status='approved', approved_by=$1, approved_at=NOW()
       WHERE id=$2
       RETURNING *`,
      [req.user.id, req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: "ไม่พบคำขอลา" });
    }

    const leave = result.rows[0];
    const leaveYear = new Date(leave.start_date).getFullYear();

    // หักวันลาใน leave_balances (Upsert และซิงค์ยอดจากคำขอลาที่อนุมัติ)
    await pool.query(
      `INSERT INTO leave_balances (user_id, leave_type_id, year, total_days, used_days)
       SELECT $1, $2, $3, lt.max_days_per_year, $4
       FROM leave_types lt WHERE lt.id = $5
       ON CONFLICT (user_id, leave_type_id, year)
       DO UPDATE SET used_days = (
         SELECT COALESCE(SUM(lr.days_count), 0)
         FROM leave_requests lr
         WHERE lr.user_id = $1
           AND lr.leave_type_id = $2
           AND lr.status = 'approved'
           AND EXTRACT(YEAR FROM lr.start_date) = $3
       )`,
      [leave.user_id, leave.leave_type_id, leaveYear, Number(leave.days_count), leave.leave_type_id]
    );

    // ดึงชื่อผู้อนุมัติ
    const approverRes = await pool.query("SELECT full_name FROM users WHERE id = $1", [req.user.id]);
    const approverName = approverRes.rows[0]?.full_name || "ผู้มีอำนาจอนุมัติ";

    // 1. แจ้งเตือนในระบบ (In-App Notification) แก่ผู้ยื่นขอลา
    await pool.query(
      `INSERT INTO notifications (user_id, type, message, related_id)
       VALUES ($1, 'leave_result', $2, $3)`,
      [leave.user_id, `คำขอลาของคุณได้รับการอนุมัติเรียบร้อยแล้ว โดย ${approverName}`, leave.id]
    );

    // 2. ส่งอีเมลแจ้งผลการอนุมัติ (Email Notification) แก่ผู้ยื่นขอลา (เบื้องหลัง)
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
          await sendLeaveApprovedNotification({
            to: applicant.email,
            applicantName: applicant.full_name,
            approverName,
            leaveType: applicant.leave_type_name,
            startDate: leave.start_date,
            endDate: leave.end_date,
            daysCount: leave.days_count
          });
        }
      } catch (emailErr) {
        console.error("[Email Notification Error - Approve Leave]:", emailErr.message);
      }
    })();

    res.json(leave);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "เกิดข้อผิดพลาดในระบบ" });
  }
}

async function reject(req, res) {
  const { reason } = req.body;

  try {
    const result = await pool.query(
      `UPDATE leave_requests
       SET status='rejected', approved_by=$1, approved_at=NOW(), reject_reason=$2
       WHERE id=$3
       RETURNING *`,
      [req.user.id, reason || "ไม่อนุมัติ", req.params.id]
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
    values.push(parseInt(year, 10), parseInt(month, 10));
    conditions.push(
      `(lr.start_date <= (MAKE_DATE($${values.length - 1}::int, $${values.length}::int, 1) + INTERVAL '1 month - 1 day')::date
        AND lr.end_date >= MAKE_DATE($${values.length - 1}::int, $${values.length}::int, 1))`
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
    let result;
    if (status === "pending") {
      result = await pool.query(
        `UPDATE leave_requests
         SET status = 'pending', approved_by = NULL, approved_at = NULL, reject_reason = $1
         WHERE id = $2
         RETURNING *`,
        [note || null, req.params.id]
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
        [req.user.id, note || "ไม่อนุมัติ", req.params.id]
      );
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

    res.json({ message: "อัปเดตสถานะคำขอเรียบร้อยแล้ว", leave });
  } catch (err) {
    console.error("Update status error:", err);
    res.status(500).json({ message: "เกิดข้อผิดพลาดในการอัปเดตสถานะคำขอ" });
  }
}

module.exports = {
  getMyRequests,
  getAllRequests,
  create,
  approve,
  reject,
  updateStatus,
  getBalance,
  getCalendar,
  updateBalance,
  getEvaluation,
  updateLateCount,
  exportEvaluationExcel,
};
