const pool = require("../config/db");
const { saveBufferToDb } = require("../utils/fileStorage");
const { logAudit } = require("../utils/auditLogger");

async function getAll(req, res) {
  try {
    const result = await pool.query(
      `SELECT a.*, u.full_name AS posted_by_name
       FROM announcements a
       LEFT JOIN users u ON u.id = a.posted_by
       ORDER BY a.created_at DESC`
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "เกิดข้อผิดพลาดในระบบ" });
  }
}

async function resolveUploadedUrl(file, userId) {
  if (!file) return null;
  if (file.buffer) {
    const stored = await saveBufferToDb(pool, {
      buffer: file.buffer,
      originalname: file.originalname,
      mimetype: file.mimetype,
      uploadedBy: userId,
    });
    return stored.url;
  }
  return `/uploads/${file.filename}`;
}

async function create(req, res) {
  let { title, content, image_url, attachment_url } = req.body;

  try {
    if (req.files?.image?.[0]) {
      image_url = await resolveUploadedUrl(req.files.image[0], req.user.id);
    } else if (req.file) {
      image_url = await resolveUploadedUrl(req.file, req.user.id);
    }

    if (req.files?.attachment?.[0]) {
      attachment_url = await resolveUploadedUrl(req.files.attachment[0], req.user.id);
    }

    const result = await pool.query(
      `INSERT INTO announcements (title, content, posted_by, image_url, attachment_url)
       VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [title, content, req.user.id, image_url || null, attachment_url || null]
    );

    await logAudit(pool, {
      actor: req.user,
      action: "CREATE_ANNOUNCEMENT",
      targetType: "announcement",
      targetId: result.rows[0]?.id,
      details: `สร้างประกาศข่าวสาร "${title}"`,
    });

    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "เกิดข้อผิดพลาดในระบบ" });
  }
}

async function update(req, res) {
  let { title, content, image_url, attachment_url } = req.body;

  try {
    if (req.files?.image?.[0]) {
      image_url = await resolveUploadedUrl(req.files.image[0], req.user.id);
    } else if (req.file) {
      image_url = await resolveUploadedUrl(req.file, req.user.id);
    }

    if (req.files?.attachment?.[0]) {
      attachment_url = await resolveUploadedUrl(req.files.attachment[0], req.user.id);
    }

    const result = await pool.query(
      `UPDATE announcements SET title=$1, content=$2, image_url=$3, attachment_url=$4 WHERE id=$5 RETURNING *`,
      [title, content, image_url || null, attachment_url || null, req.params.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ message: "ไม่พบประกาศ" });
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "เกิดข้อผิดพลาดในระบบ" });
  }
}

async function remove(req, res) {
  try {
    const existing = await pool.query("SELECT id, title, image_url, attachment_url FROM announcements WHERE id = $1", [
      req.params.id,
    ]);
    const ann = existing.rows[0];
    if (ann) {
      for (const u of [ann.image_url, ann.attachment_url]) {
        const m = String(u || "").match(/^\/api\/files\/(\d+)/);
        if (m) {
          await pool.query("DELETE FROM uploaded_files WHERE id = $1", [parseInt(m[1], 10)]).catch(() => {});
        }
      }
    }
    await pool.query("DELETE FROM announcements WHERE id = $1", [req.params.id]);
    await logAudit(pool, {
      actor: req.user,
      action: "DELETE_ANNOUNCEMENT",
      targetType: "announcement",
      targetId: req.params.id,
      details: `ลบประกาศข่าวสาร "${ann?.title || `#${req.params.id}`}"`,
    });
    res.json({ message: "ลบประกาศแล้ว" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "เกิดข้อผิดพลาดในระบบ" });
  }
}

module.exports = { getAll, create, update, remove };
