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
  User,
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
 * คอมโพเนนต์แสดงสถานะและปุ่มกดยืนยันคำขอลาแบบไทม์ไลน์แนวตั้ง (6 ขั้นตอนตามแบบฟอร์ม มกส.)
 * อ่านชื่อตำแหน่งและชื่อผู้รับผิดชอบได้ครบเต็มบรรทัด ไม่ถูกตัดคำ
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

  const isFullyApproved =
    request?.status === "approved" || (approvedCount === totalSteps && rejectedCount === 0);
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
    <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
      {/* Header Banner */}
      <div
        className={`px-4 sm:px-5 py-3.5 border-b ${
          isFullyApproved
            ? "bg-emerald-50/80 border-emerald-100"
            : isRejected
            ? "bg-rose-50/80 border-rose-100"
            : "bg-slate-50/90 border-slate-100"
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                isFullyApproved
                  ? "bg-emerald-600 text-white"
                  : isRejected
                  ? "bg-rose-600 text-white"
                  : "bg-red-800 text-white"
              }`}
            >
              {isFullyApproved ? (
                <ShieldCheck className="w-4 h-4" />
              ) : isRejected ? (
                <XCircle className="w-4 h-4" />
              ) : (
                <ShieldAlert className="w-4 h-4" />
              )}
            </div>
            <div>
              <h4 className="text-xs sm:text-sm font-extrabold text-slate-900">
                ลำดับการยืนยันคำขอลา ({approvedCount}/{totalSteps} คน)
              </h4>
              <p
                className={`text-[11px] font-semibold ${
                  isFullyApproved
                    ? "text-emerald-700"
                    : isRejected
                    ? "text-rose-700"
                    : "text-amber-700"
                }`}
              >
                {isFullyApproved
                  ? "ยืนยันครบทุกขั้นตอนแล้ว • อนุมัติให้ลาได้"
                  : isRejected
                  ? "ไม่อนุมัติคำขอลา (ไม่สามารถลาได้)"
                  : "ยังไม่สามารถลาได้ — ต้องรอผู้ยืนยันกดยืนยันครบทุกคน"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 self-start sm:self-center">
            <div className="w-24 sm:w-28 h-2 bg-slate-200/90 rounded-full overflow-hidden">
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
            <span
              className={`text-xs font-black tabular-nums ${
                isFullyApproved
                  ? "text-emerald-700"
                  : isRejected
                  ? "text-rose-700"
                  : "text-slate-700"
              }`}
            >
              {progressPct}%
            </span>
          </div>
        </div>
      </div>

      {/* Vertical Timeline List */}
      <div className="p-4 sm:p-5">
        <div className="relative space-y-2.5">
          {steps.map((step, idx) => {
            const isStepApproved = step.status === "approved";
            const isStepRejected = step.status === "rejected";
            const isLast = idx === steps.length - 1;
            const canAct = canActOnStep(step);
            const docSymbol = CIRCLED_NUMS[String(step.doc_number)] || `#${step.step_order}`;
            const isBusy = submittingStep === step.step_order;
            const showCommentBox =
              activeCommentStep && activeCommentStep.stepOrder === step.step_order;

            const personName =
              isStepApproved || isStepRejected
                ? step.acted_by_name || step.assigned_user_name || "ผู้ยืนยัน"
                : step.assigned_user_name || "Admin / Staff / Head";

            return (
              <div key={step.step_order} className="relative flex items-stretch gap-3">
                {/* Timeline Indicator Column */}
                <div className="flex flex-col items-center shrink-0 pt-3">
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-black z-10 ring-4 ring-white shadow-2xs ${
                      isStepApproved
                        ? "bg-emerald-600 text-white"
                        : isStepRejected
                        ? "bg-rose-600 text-white"
                        : canAct
                        ? "bg-red-800 text-white"
                        : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {isStepApproved ? (
                      <Check className="w-4 h-4 stroke-[3]" />
                    ) : isStepRejected ? (
                      <X className="w-4 h-4 stroke-[3]" />
                    ) : (
                      <span>{step.step_order}</span>
                    )}
                  </div>
                  {!isLast && (
                    <div
                      className={`w-0.5 flex-1 mt-1 rounded-full ${
                        isStepApproved ? "bg-emerald-300" : "bg-slate-200"
                      }`}
                    />
                  )}
                </div>

                {/* Step Row Card */}
                <div
                  className={`flex-1 min-w-0 rounded-xl border px-3.5 py-2.5 transition-all ${
                    isStepApproved
                      ? "bg-emerald-50/45 border-emerald-200/80"
                      : isStepRejected
                      ? "bg-rose-50/60 border-rose-200"
                      : canAct
                      ? "bg-red-50/40 border-red-300 ring-2 ring-red-800/10"
                      : "bg-slate-50/60 border-slate-200/80"
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    {/* Left: Full Title + Person */}
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-bold text-slate-500">
                          ช่อง {docSymbol}
                        </span>
                        <span className="text-xs sm:text-sm font-extrabold text-slate-900 leading-snug">
                          {step.step_title}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1">
                          <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <strong className="font-semibold text-slate-800">{personName}</strong>
                        </span>
                        {step.acted_at && (
                          <span className="text-[11px] text-slate-500">
                            • {formatThaiDateTime(step.acted_at)}
                          </span>
                        )}
                      </div>

                      {step.comment && (
                        <p className="mt-1.5 inline-flex items-start gap-1.5 text-xs text-slate-700 bg-white border border-slate-200/80 rounded-lg px-2.5 py-1">
                          <MessageSquare className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                          <span>{step.comment}</span>
                        </p>
                      )}
                    </div>

                    {/* Right: Status Badge or Action Buttons */}
                    <div className="flex items-center gap-1.5 shrink-0 self-start sm:self-center">
                      {isStepApproved ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          ยืนยันแล้ว
                        </span>
                      ) : isStepRejected ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                          <XCircle className="w-3.5 h-3.5" />
                          ไม่อนุมัติ
                        </span>
                      ) : canAct && !showCommentBox ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleConfirmAction(step.step_order, "approved", "")}
                            className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-2xs transition cursor-pointer disabled:opacity-50"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{isBusy ? "กำลังบันทึก..." : "กดยืนยัน"}</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setActiveCommentStep({
                                stepOrder: step.step_order,
                                action: "approved",
                              });
                              setCommentText("");
                            }}
                            title="ยืนยันพร้อมระบุความเห็น"
                            className="p-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg transition cursor-pointer disabled:opacity-50"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setActiveCommentStep({
                                stepOrder: step.step_order,
                                action: "rejected",
                              });
                              setCommentText("");
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 rounded-lg text-xs font-bold transition cursor-pointer disabled:opacity-50"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>ไม่อนุมัติ</span>
                          </button>
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100/90 text-amber-900 border border-amber-200">
                          {interactive && request?.status === "pending" ? (
                            <Lock className="w-3 h-3" />
                          ) : (
                            <Clock className="w-3 h-3" />
                          )}
                          รอยืนยัน
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Comment Input Drawer */}
                  {canAct && showCommentBox && (
                    <div className="mt-2.5 pt-2.5 border-t border-slate-200/80 flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={commentText}
                        onChange={(e) => setCommentText(e.target.value)}
                        placeholder={
                          activeCommentStep.action === "rejected"
                            ? "ระบุเหตุผลที่ไม่อนุมัติ..."
                            : "ระบุความเห็นเพิ่มเติม (เช่น เห็นควรอนุญาต)..."
                        }
                        className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-red-800/20 focus:border-red-800"
                      />
                      <div className="flex items-center justify-end gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveCommentStep(null);
                            setCommentText("");
                          }}
                          className="px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg font-semibold cursor-pointer"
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
                          className={`px-3 py-1.5 text-xs text-white rounded-lg font-bold cursor-pointer disabled:opacity-50 ${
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
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
