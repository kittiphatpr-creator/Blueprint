const pool = require("../config/db");
const { saveBufferToDb, fixMulterFilename } = require("../utils/fileStorage");
const { logAudit } = require("../utils/auditLogger");

/**
 * GET /documents?search=&category=&user_id=
 * ขอบเขตข้อมูลตาม role ทำใน route middleware ไม่ใช่ที่นี่ (ดู routes/documents.js)
 */
async function getAll(req, res) {
  const { search, category, user_id } = req.query;

  const conditions = [];
  const values = [];

  if (search) {
    values.push(`%${search}%`);
    conditions.push(`title ILIKE $${values.length}`);
  }
  if (category) {
    values.push(category);
    conditions.push(`category = $${values.length}`);
  }
  if (user_id) {
    values.push(user_id);
    conditions.push(`user_id = $${values.length}`);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  try {
    const result = await pool.query(
      `SELECT d.*, u.full_name AS owner_name
       FROM documents d
       LEFT JOIN users u ON u.id = d.user_id
       ${whereClause}
       ORDER BY d.uploaded_at DESC`,
      values
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "เกิดข้อผิดพลาดในระบบ" });
  }
}

async function upload(req, res) {
  const { title, category } = req.body;

  if (!req.file) {
    return res.status(400).json({ message: "กรุณาแนบไฟล์" });
  }

  try {
    let file_url;
    const decodedName = fixMulterFilename(req.file.originalname);

    if (req.file.buffer) {
      const stored = await saveBufferToDb(pool, {
        buffer: req.file.buffer,
        originalname: decodedName,
        mimetype: req.file.mimetype,
        uploadedBy: req.user.id,
      });
      file_url = stored.url;
    } else {
      file_url = `/uploads/${req.file.filename}`;
    }

    const finalTitle = title && title.trim() ? title.trim() : decodedName;
    const result = await pool.query(
      `INSERT INTO documents (user_id, title, file_url, category)
       VALUES ($1,$2,$3,$4) RETURNING *`,
      [req.user.id, finalTitle, file_url, category]
    );

    await logAudit(pool, {
      actor: req.user,
      action: "UPLOAD_DOCUMENT",
      targetType: "document",
      targetId: result.rows[0]?.id,
      details: `อัปโหลดเอกสาร "${finalTitle}" (${category || "เอกสารทั่วไป"})`,
    });

    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "เกิดข้อผิดพลาดในการอัปโหลดเอกสาร" });
  }
}

async function remove(req, res) {
  try {
    const docRes = await pool.query("SELECT * FROM documents WHERE id = $1", [req.params.id]);
    if (docRes.rows.length === 0) {
      return res.status(404).json({ message: "ไม่พบเอกสาร" });
    }
    const doc = docRes.rows[0];

    // ตรวจสอบสิทธิ์: เฉพาะ Admin, Staff หรือเจ้าของเอกสารเท่านั้นที่ลบได้ (แบบฟอร์มกลางลบได้เฉพาะ Admin)
    const isTemplate = String(doc.file_url || "").startsWith("template://");
    if (isTemplate && req.user.role !== "admin") {
      return res.status(403).json({ message: "เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่สามารถลบแบบฟอร์มกลางได้" });
    }
    if (
      !["admin", "staff"].includes(req.user.role) &&
      Number(doc.user_id) !== Number(req.user.id)
    ) {
      return res.status(403).json({ message: "คุณไม่มีสิทธิ์ลบเอกสารของผู้อื่น" });
    }

    // ถ้าไฟล์เก็บใน uploaded_files ให้ลบออกด้วย
    const fileMatch = String(doc.file_url || "").match(/^\/api\/files\/(\d+)/);
    if (fileMatch) {
      await pool.query("DELETE FROM uploaded_files WHERE id = $1", [parseInt(fileMatch[1], 10)]).catch(() => {});
    }

    await pool.query("DELETE FROM documents WHERE id = $1", [req.params.id]);

    await logAudit(pool, {
      actor: req.user,
      action: "DELETE_DOCUMENT",
      targetType: "document",
      targetId: doc.id,
      details: `ลบเอกสาร "${doc.title}" ออกจากคลังเอกสาร`,
    });

    res.json({ message: "ลบเอกสารแล้ว" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "เกิดข้อผิดพลาดในระบบ" });
  }
}

module.exports = { getAll, upload, remove };
