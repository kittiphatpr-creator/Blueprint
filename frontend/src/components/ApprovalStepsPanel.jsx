import { useState } from "react";
import { leaveService } from "../services/leaveService";
import { formatThaiDateTime } from "../utils/dateUtils";
import {
  CheckCircle2,
  XCircle,
  Clock,
  Lock,
  Check,
  X,
  MessageSquare,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";

const CIRCLED_NUMS = {
  "2": "❷",
  "3": "❸",
  "4": "❹",
  "5": "❺",
  "6": "❻",
  "7": "❼",
};

/**
 * คอมโพเนนต์แสดงสถานะและปุ่มกดยืนยันคำขอลาครบทุกขั้นตอน (6 ขั้นตอนตามแบบฟอร์ม มกส.)
 * กฎเข้มงวด: ต้องยืนยันครบทุกคน (100%) คำขอลาจึงจะอนุมัติและลาได้
 */
export default function ApprovalStepsPanel({
  request,
  currentUser,
  interactive = false,
  onUpdated,
  onToast,
}) {
  const steps = Array.isArray(request?.approval_steps) ? request.approval_steps : [];
  const totalSteps = steps.length;
  const approvedCount = steps.filter((s) => s.status === "approved").length;
  const rejectedCount = steps.filter((s) => s.status === "rejected").length;
  const progressPct = totalSteps > 0 ? Math.round((approvedCount / totalSteps) * 100) : 0;

  const [activeCommentStep, setActiveCommentStep] = useState(null); // { stepOrder, action }
  const [commentText, setCommentText] = useState("");
  const [submittingStep, setSubmittingStep] = useState(null);

  if (totalSteps === 0) return null;

  const isFullyApproved = request?.status === "approved" || (approvedCount === totalSteps && rejectedCount === 0);
  const isRejected = request?.status === "rejected" || rejectedCount > 0;

  const canActOnStep = (step) => {
    if (!interactive) return false;
    if (request?.status !== "pending") return false;
    if (step.status !== "pending") return false;
    if (!currentUser) return false;
    if (step.assigned_user_id) {
      return Number(step.assigned_user_id) === Number(currentUser.id);
    }
    return ["admin", "staff", "head"].includes(currentUser.role);
  };

  const handleConfirmAction = async (stepOrder, action, comment = "") => {
    setSubmittingStep(stepOrder);
    try {
      const res = await leaveService.actOnApprovalStep(request.id, stepOrder, action, comment);
      setActiveCommentStep(null);
      setCommentText("");
      if (onToast) {
        onToast({
          text: res?.message || "บันทึกการยืนยันเรียบร้อยแล้ว",
          type: "success",
        });
      }
      if (onUpdated) {
        await onUpdated(res?.leave);
      }
    } catch (err) {
      if (onToast) {
        onToast({
          text: err.response?.data?.message || "ไม่สามารถบันทึกการยืนยันได้",
          type: "error",
        });
      }
    } finally {
      setSubmittingStep(null);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200/90 bg-slate-50/70 p-3.5 sm:p-4 space-y-3">
      {/* Header & Progress Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-extrabold text-slate-800">
            สถานะการยืนยันตามขั้นตอนเอกสาร:
          </span>
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
              isFullyApproved
                ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                : isRejected
                ? "bg-rose-100 text-rose-800 border border-rose-200"
                : "bg-amber-100 text-amber-900 border border-amber-300"
            }`}
          >
            {isFullyApproved ? (
              <>
                <ShieldCheck className="w-3.5 h-3.5" />
                ยืนยันครบทุกคนแล้ว ({approvedCount}/{totalSteps} คน) • อนุมัติให้ลาได้
              </>
            ) : isRejected ? (
              <>
                <XCircle className="w-3.5 h-3.5" />
                ไม่อนุมัติคำขอลา (ไม่สามารถลาได้)
              </>
            ) : (
              <>
                <ShieldAlert className="w-3.5 h-3.5" />
                ยืนยันแล้ว {approvedCount}/{totalSteps} คน • ยังไม่สามารถลาได้ (รอครบทุกคน)
              </>
            )}
          </span>
        </div>

        <span className="text-[11px] font-bold text-slate-500">
          ความคืบหน้า {progressPct}%
        </span>
      </div>

      {/* Progress Track */}
      <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            isFullyApproved
              ? "bg-emerald-600"
              : isRejected
              ? "bg-rose-500"
              : "bg-amber-500"
          }`}
          style={{ width: `${isRejected ? 100 : progressPct}%` }}
        />
      </div>

      {/* Steps Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {steps.map((step) => {
          const isStepApproved = step.status === "approved";
          const isStepRejected = step.status === "rejected";
          const canAct = canActOnStep(step);
          const docSymbol = CIRCLED_NUMS[String(step.doc_number)] || `#${step.step_order}`;
          const isBusy = submittingStep === step.step_order;
          const showCommentBox =
            activeCommentStep && activeCommentStep.stepOrder === step.step_order;

          return (
            <div
              key={step.step_order}
              className={`rounded-xl p-3 border text-xs transition-all flex flex-col justify-between gap-2 ${
                isStepApproved
                  ? "bg-emerald-50/80 border-emerald-200"
                  : isStepRejected
                  ? "bg-rose-50/80 border-rose-300"
                  : canAct
                  ? "bg-white border-red-400 ring-2 ring-red-800/10 shadow-2xs"
                  : "bg-white border-slate-200/80"
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-start justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`inline-flex items-center justify-center w-6 h-6 rounded-lg text-xs font-black shrink-0 ${
                        isStepApproved
                          ? "bg-emerald-600 text-white"
                          : isStepRejected
                          ? "bg-rose-600 text-white"
                          : canAct
                          ? "bg-red-800 text-white"
                          : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {docSymbol}
                    </span>
                    <span className="font-extrabold text-slate-900 leading-tight truncate">
                      {step.step_title}
                    </span>
                  </div>

                  {isStepApproved ? (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded-md shrink-0">
                      <CheckCircle2 className="w-3 h-3" />
                      ยืนยันแล้ว
                    </span>
                  ) : isStepRejected ? (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-rose-700 bg-rose-100 px-1.5 py-0.5 rounded-md shrink-0">
                      <XCircle className="w-3 h-3" />
                      ไม่อนุมัติ
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded-md shrink-0">
                      <Clock className="w-3 h-3" />
                      รอยืนยัน
                    </span>
                  )}
                </div>

                {/* Assigned / Acted Person */}
                <p className="text-[11px] text-slate-600">
                  {isStepApproved || isStepRejected ? (
                    <>
                      ผู้ดำเนินการ:{" "}
                      <strong className="text-slate-900">
                        {step.acted_by_name || step.assigned_user_name || "ผู้ยืนยัน"}
                      </strong>
                    </>
                  ) : (
                    <>
                      ผู้รับผิดชอบ:{" "}
                      <strong className="text-slate-800">
                        {step.assigned_user_name || "Admin / Staff / Head"}
                      </strong>
                    </>
                  )}
                </p>

                {step.acted_at && (
                  <p className="text-[10px] text-slate-500">
                    เมื่อ: {formatThaiDateTime(step.acted_at)}
                  </p>
                )}

                {step.comment && (
                  <p className="text-[11px] text-slate-700 bg-white/80 border border-slate-200/70 rounded-lg px-2 py-1 mt-1">
                    <MessageSquare className="w-3 h-3 inline mr-1 text-slate-400" />
                    {step.comment}
                  </p>
                )}
              </div>

              {/* Action Controls for the assigned approver */}
              {canAct && !showCommentBox && (
                <div className="flex items-center gap-1.5 pt-1 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleConfirmAction(step.step_order, "approved", "")}
                    className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold transition cursor-pointer disabled:opacity-50"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{isBusy ? "กำลังบันทึก..." : "กดยืนยัน"}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      setActiveCommentStep({ stepOrder: step.step_order, action: "approved" });
                      setCommentText("");
                    }}
                    title="ยืนยันพร้อมระบุความเห็น"
                    className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition cursor-pointer disabled:opacity-50"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      setActiveCommentStep({ stepOrder: step.step_order, action: "rejected" });
                      setCommentText("");
                    }}
                    className="inline-flex items-center justify-center gap-1 px-2 py-1.5 bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 rounded-lg text-[11px] font-bold transition cursor-pointer disabled:opacity-50"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>ไม่อนุมัติ</span>
                  </button>
                </div>
              )}

              {/* Optional Comment Form */}
              {canAct && showCommentBox && (
                <div className="pt-1.5 border-t border-slate-200 space-y-1.5">
                  <input
                    type="text"
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder={
                      activeCommentStep.action === "rejected"
                        ? "ระบุเหตุผลที่ไม่อนุมัติ..."
                        : "ระบุความเห็นเพิ่มเติม (เช่น เห็นควรอนุญาต)..."
                    }
                    className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-[11px] focus:bg-white focus:outline-none focus:border-red-800"
                  />
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveCommentStep(null);
                        setCommentText("");
                      }}
                      className="px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-100 rounded-md font-semibold cursor-pointer"
                    >
                      ยกเลิก
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        handleConfirmAction(
                          step.step_order,
                          activeCommentStep.action,
                          commentText.trim()
                        )
                      }
                      className={`px-2.5 py-1 text-[11px] text-white rounded-md font-bold cursor-pointer disabled:opacity-50 ${
                        activeCommentStep.action === "rejected"
                          ? "bg-rose-600 hover:bg-rose-700"
                          : "bg-emerald-600 hover:bg-emerald-700"
                      }`}
                    >
                      {isBusy
                        ? "กำลังบันทึก..."
                        : activeCommentStep.action === "rejected"
                        ? "ยืนยันไม่อนุมัติ"
                        : "บันทึกการยืนยัน"}
                    </button>
                  </div>
                </div>
              )}

              {/* Locked Notice when assigned to another person */}
              {interactive &&
                request?.status === "pending" &&
                step.status === "pending" &&
                !canAct && (
                  <div className="flex items-center gap-1 text-[10px] text-slate-400 pt-1 border-t border-slate-100">
                    <Lock className="w-3 h-3 shrink-0" />
                    <span className="truncate">
                      รอ {step.assigned_user_name || "ผู้รับผิดชอบ"} กดยืนยันด้วยตนเอง
                    </span>
                  </div>
                )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
