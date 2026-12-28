const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const { ensureUploadedFilesTable } = require("../utils/fileStorage");

async function serveFile(req, res) {
  const fileId = parseInt(req.params.id, 10);
  if (!fileId || isNaN(fileId)) {
    return res.status(400).json({ message: "รหัสไฟล์ไม่ถูกต้อง" });
  }

  try {
    await ensureUploadedFilesTable(pool);
    const result = await pool.query(
      `SELECT id, filename, mime_type, data_base64 FROM uploaded_files WHERE id = $1`,
      [fileId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: "ไม่พบไฟล์เอกสาร" });
    }

    const file = result.rows[0];
    const buffer = Buffer.from(file.data_base64, "base64");
    const safeAscii = file.filename.replace(/[^\x20-\x7E]/g, "_") || "download";

    res.setHeader("Content-Type", file.mime_type || "application/octet-stream");
    res.setHeader("Content-Length", buffer.length);
    res.setHeader(
      "Content-Disposition",
      `inline; filename="${safeAscii}"; filename*=UTF-8''${encodeURIComponent(file.filename)}`
    );
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.send(buffer);
  } catch (err) {
    console.error("serveFile error:", err);
    res.status(500).json({ message: "เกิดข้อผิดพลาดในการโหลดไฟล์" });
  }
}

router.get("/:id", serveFile);
router.get("/:id/:filename", serveFile);

module.exports = router;
