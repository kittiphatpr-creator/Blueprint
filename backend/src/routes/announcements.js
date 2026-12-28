const express = require("express");
const multer = require("multer");
const router = express.Router();
const announcementController = require("../controllers/announcementController");
const { requireAuth, requireRole } = require("../middleware/auth");

// เก็บใน Memory แล้วบันทึกลงฐานข้อมูลถาวร (ป้องกันรูป/ไฟล์แนบประกาศหายเมื่อ Render รีสตาร์ท)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 }, // 20MB
});

const announcementUpload = upload.fields([
  { name: "image", maxCount: 1 },
  { name: "attachment", maxCount: 1 },
]);

router.use(requireAuth);

router.get("/", announcementController.getAll);
router.post("/", requireRole(["staff", "admin"]), announcementUpload, announcementController.create);
router.put("/:id", requireRole(["staff", "admin"]), announcementUpload, announcementController.update);
router.delete("/:id", requireRole(["staff", "admin"]), announcementController.remove);

module.exports = router;
