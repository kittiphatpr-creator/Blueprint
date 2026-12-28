const express = require("express");
const multer = require("multer");
const router = express.Router();
const documentController = require("../controllers/documentController");
const { requireAuth } = require("../middleware/auth");

// เก็บใน Memory แล้วบันทึกลงฐานข้อมูลถาวร (ป้องกันไฟล์หายเมื่อ Render รีสตาร์ท)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 }, // 15MB
});

router.use(requireAuth);

router.get("/", documentController.getAll);
router.post("/", upload.single("file"), documentController.upload);
router.delete("/:id", documentController.remove);

module.exports = router;
