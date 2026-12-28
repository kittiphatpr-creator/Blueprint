const jwt = require("jsonwebtoken");
const pool = require("../config/db");

const JWT_SECRET = process.env.JWT_SECRET || "faculty_super_secret_jwt_key_2026";

/**
 * requireAuth
 * เช็ค JWT token จาก Authorization header (Bearer token)
 * และซิงก์ role / department_id ล่าสุดจากฐานข้อมูล เพื่อให้การเปลี่ยนสิทธิ์มีผลทันที
 */
async function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ message: "ไม่พบ token กรุณาเข้าสู่ระบบ" });
  }

  const token = authHeader.split(" ")[1];

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded; // { id, role, department_id }

    try {
      const userRes = await pool.query(
        "SELECT id, role, department_id, full_name FROM users WHERE id = $1",
        [decoded.id]
      );
      if (userRes.rows && userRes.rows.length > 0) {
        req.user = {
          ...decoded,
          id: userRes.rows[0].id,
          role: userRes.rows[0].role,
          department_id: userRes.rows[0].department_id,
          full_name: userRes.rows[0].full_name,
        };
      }
    } catch {
      // fallback to JWT claims if transient DB check fails
    }

    next();
  } catch (err) {
    return res.status(401).json({ message: "Token ไม่ถูกต้องหรือหมดอายุ" });
  }
}

/**
 * requireRole(['admin', 'head'])
 * ต้องใช้ต่อจาก requireAuth เสมอ (ต้องมี req.user ก่อน)
 */
function requireRole(allowedRoles = []) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ message: "ไม่มีสิทธิ์เข้าถึงข้อมูลนี้" });
    }
    next();
  };
}

module.exports = { requireAuth, requireRole };
