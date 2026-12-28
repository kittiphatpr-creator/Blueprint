const express = require("express");
const router = express.Router();
const leaveController = require("../controllers/leaveController");
const { requireAuth, requireRole } = require("../middleware/auth");

router.use(requireAuth);

router.get("/me", leaveController.getMyRequests);
router.get("/calendar", leaveController.getCalendar);
router.get("/approval-config", leaveController.getApprovalStepsConfig);
router.put("/approval-config", requireRole(["admin", "staff"]), leaveController.updateApprovalStepsConfig);
router.get("/", leaveController.getAllRequests);
router.post("/", leaveController.create);

router.delete("/:id/cancel", leaveController.cancelMyRequest);
router.patch("/:id/steps/:stepOrder", leaveController.actOnApprovalStep);
router.patch("/:id/approve", requireRole(["head", "staff", "admin"]), leaveController.approve);
router.patch("/:id/reject", requireRole(["head", "staff", "admin"]), leaveController.reject);
router.patch("/:id/status", requireRole(["head", "staff", "admin"]), leaveController.updateStatus);

module.exports = router;
