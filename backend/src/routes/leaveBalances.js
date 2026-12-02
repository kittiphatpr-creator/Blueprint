const express = require("express");
const router = express.Router();
const leaveController = require("../controllers/leaveController");
const { requireAuth } = require("../middleware/auth");

router.use(requireAuth);

router.get("/evaluation-report/excel", leaveController.exportEvaluationExcel);
router.get("/evaluation/me", leaveController.getEvaluation);
router.get("/evaluation/:userId", leaveController.getEvaluation);
router.put("/evaluation/:userId/late", leaveController.updateLateCount);

router.get("/me", leaveController.getBalance);
router.get("/:userId", leaveController.getBalance);
router.put("/:userId", leaveController.updateBalance);

module.exports = router;
