/**
 * ระบบจัดเก็บไฟล์อัปโหลดลงฐานข้อมูลถาวร (Persistent DB File Storage)
 * แก้ปัญหาไฟล์ใน /uploads หายทุกครั้งที่เซิร์ฟเวอร์ Render Free Tier รีสตาร์ท
 * รองรับทั้ง PostgreSQL (Supabase) และ SQLite
 */

let filesTableEnsured = false;

async function ensureUploadedFilesTable(pool) {
  if (filesTableEnsured) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS uploaded_files (
        id SERIAL PRIMARY KEY,
        filename VARCHAR(255) NOT NULL,
        mime_type VARCHAR(150) NOT NULL,
        size_bytes INTEGER NOT NULL DEFAULT 0,
        data_base64 TEXT NOT NULL,
        uploaded_by INTEGER,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    filesTableEnsured = true;
  } catch (err) {
    console.error("ensureUploadedFilesTable warning:", err.message);
  }
}

function fixMulterFilename(rawName) {
  if (!rawName) return "document";
  // ถ้ามีอักษรไทย Unicode ถูกต้องอยู่แล้ว ห้ามแปลงซ้ำ
  if (/[\u0E00-\u0E7F]/.test(rawName)) return rawName;
  // แก้ชื่อไฟล์ภาษาไทยที่ multer อ่านเป็น latin1 (0x80-0xFF) ให้กลับมาเป็น UTF-8
  if (/[\u0080-\u00FF]/.test(rawName)) {
    try {
      const decoded = Buffer.from(rawName, "latin1").toString("utf8");
      if (!decoded.includes("\uFFFD")) {
        return decoded;
      }
    } catch {}
  }
  return rawName;
}

async function saveBufferToDb(pool, { buffer, originalname, mimetype, uploadedBy = null }) {
  await ensureUploadedFilesTable(pool);
  const cleanName = fixMulterFilename(originalname || "file").replace(/[\\/:"*?<>|]/g, "_");
  const mime = mimetype || "application/octet-stream";
  const b64 = buffer.toString("base64");

  const res = await pool.query(
    `INSERT INTO uploaded_files (filename, mime_type, size_bytes, data_base64, uploaded_by)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, filename, mime_type, size_bytes`,
    [cleanName, mime, buffer.length, b64, uploadedBy]
  );

  const row = res.rows[0];
  return {
    id: row.id,
    filename: row.filename,
    url: `/api/files/${row.id}/${encodeURIComponent(row.filename)}`,
  };
}

module.exports = {
  ensureUploadedFilesTable,
  saveBufferToDb,
  fixMulterFilename,
};
