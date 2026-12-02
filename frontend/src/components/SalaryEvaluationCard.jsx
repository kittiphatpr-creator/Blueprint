import { useState, useEffect } from "react";
import { leaveService } from "../services/leaveService";
import {
  AlertTriangle,
  CheckCircle2,
  CalendarRange,
  Clock,
  CalendarCheck,
  TrendingUp,
  Plus,
  Minus,
  Download,
} from "lucide-react";

/**
 * การ์ดแสดงเกณฑ์การประเมินเลื่อนขั้นเงินเดือน (รอบละ 6 เดือน ใน 1 ปีงบประมาณ 1 ต.ค. - 30 ก.ย.)
 * - ลาป่วย + ลากิจ ไม่เกิน 8 ครั้ง / 23 วัน (*ถ้าเกินนี้มีผลกับการเลื่อนขั้นเงินเดือน)
 * - มาสาย ไม่เกิน 9 ครั้ง (*ถ้าเกินนี้มีผลกับการเลื่อนขั้นเงินเดือน)
 */
export default function SalaryEvaluationCard({
  evaluation,
  canEditLate = false,
  compact = false,
  onUpdated,
}) {
  const [evalData, setEvalData] = useState(evaluation || null);
  const [selectedRound, setSelectedRound] = useState(evaluation?.current_round || 1);
  const [savingLate, setSavingLate] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);

  const handleExportRoundExcel = async () => {
    if (exportingExcel) return;
    setExportingExcel(true);
    try {
      await leaveService.downloadEvaluationExcel({
        fiscal_year: evalData.fiscal_year,
        round: selectedRound,
        scope: canEditLate ? "all" : "me",
      });
    } catch (err) {
      console.error("Failed to export evaluation excel:", err);
      alert("เกิดข้อผิดพลาดในการส่งออกไฟล์ Excel");
    } finally {
      setExportingExcel(false);
    }
  };

  useEffect(() => {
    if (evaluation) {
      setEvalData(evaluation);
      setSelectedRound(evaluation.current_round || 1);
    }
  }, [evaluation]);

  if (!evalData) return null;

  const roundStats = evalData.rounds?.[selectedRound] || evalData.active;
  if (!roundStats) return null;

  const {
    sick_personal_times,
    sick_personal_days,
    late_count,
    max_leave_times,
    max_leave_days,
    max_late_times,
    is_leave_times_exceeded,
    is_leave_days_exceeded,
    is_leave_exceeded,
    is_late_exceeded,
    has_salary_impact,
  } = roundStats;

  const handleAdjustLate = async (delta) => {
    if (!canEditLate || savingLate) return;
    const nextCount = Math.max(0, (Number(late_count) || 0) + delta);
    setSavingLate(true);
    try {
      const res = await leaveService.updateUserLateCount(evalData.user_id, {
        fiscal_year: evalData.fiscal_year,
        round: selectedRound,
        late_count: nextCount,
      });
      if (res?.evaluation) {
        setEvalData(res.evaluation);
        if (onUpdated) onUpdated(res.evaluation);
      }
    } catch (err) {
      console.error("Failed to update late count:", err);
    } finally {
      setSavingLate(false);
    }
  };

  const timesPct = Math.min(100, Math.round((sick_personal_times / max_leave_times) * 100));
  const daysPct = Math.min(100, Math.round((sick_personal_days / max_leave_days) * 100));
  const latePct = Math.min(100, Math.round((late_count / max_late_times) * 100));

  return (
    <div
      className={`bg-white rounded-2xl border shadow-xs overflow-hidden transition-all ${
        has_salary_impact
          ? "border-red-300 ring-2 ring-red-500/15"
          : "border-slate-200/80"
      }`}
    >
      {/* Top Red Alert Banner when exceeded */}
      {has_salary_impact && (
        <div className="bg-gradient-to-r from-red-700 via-rose-700 to-red-800 text-white px-4 sm:px-5 py-3 flex items-start gap-3">
          <div className="p-1.5 bg-white/15 rounded-xl shrink-0 mt-0.5">
            <AlertTriangle className="w-5 h-5 text-amber-300" />
          </div>
          <div className="space-y-1 text-xs sm:text-sm">
            <p className="font-extrabold tracking-tight">
              แจ้งเตือนเกินเกณฑ์รอบประเมินเงินเดือน — ถ้าเกินนี้มีผลกับการเลื่อนขั้นเงินเดือน
            </p>
            <ul className="text-[11px] sm:text-xs text-red-100 space-y-0.5 list-disc pl-4">
              {is_leave_exceeded && (
                <li>
                  <strong>ลาป่วย + ลากิจส่วนตัว</strong> ใน{roundStats.label} อยู่ที่{" "}
                  <strong>
                    {sick_personal_times} ครั้ง / {sick_personal_days} วัน
                  </strong>{" "}
                  (เกณฑ์ไม่เกิน {max_leave_times} ครั้ง / {max_leave_days} วัน)
                </li>
              )}
              {is_late_exceeded && (
                <li>
                  <strong>การมาสาย</strong> ใน{roundStats.label} อยู่ที่{" "}
                  <strong>{late_count} ครั้ง</strong> (เกณฑ์ไม่เกิน {max_late_times} ครั้ง)
                </li>
              )}
            </ul>
          </div>
        </div>
      )}

      <div className={compact ? "p-4 space-y-3.5" : "p-5 sm:p-6 space-y-4"}>
        {/* Header & Fiscal Year Info */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div
              className={`p-2 rounded-xl shrink-0 ${
                has_salary_impact
                  ? "bg-red-100 text-red-700"
                  : "bg-red-50 text-red-800"
              }`}
            >
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                  เกณฑ์ประเมินเลื่อนขั้นเงินเดือน (รอบ 6 เดือน)
                </h3>
                {has_salary_impact ? (
                  <span className="text-[10px] font-bold bg-red-100 text-red-800 border border-red-200 px-2 py-0.5 rounded-full">
                    เกินเกณฑ์ • มีผลเลื่อนขั้นเงินเดือน
                  </span>
                ) : (
                  <span className="text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    อยู่ในเกณฑ์ปกติ
                  </span>
                )}
              </div>
              <p className="text-[11px] sm:text-xs text-slate-600 mt-0.5 flex items-center gap-1">
                <CalendarRange className="w-3.5 h-3.5 text-red-700 shrink-0" />
                <span>{evalData.fiscal_year_label}</span>
              </p>
            </div>
          </div>

          {/* Round Switcher (รอบที่ 1 / รอบที่ 2) + Export Excel */}
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <div className="inline-flex p-1 bg-slate-100 rounded-xl border border-slate-200/80">
              {[1, 2].map((r) => {
                const info = evalData.rounds?.[r];
                const isSelected = selectedRound === r;
                const isCurrent = evalData.current_round === r;
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setSelectedRound(r)}
                    className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer flex items-center gap-1 ${
                      isSelected
                        ? "bg-red-800 text-white shadow-2xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <span>{info?.shortLabel || `รอบที่ ${r}`}</span>
                    {isCurrent && (
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          isSelected ? "bg-amber-300" : "bg-red-600"
                        }`}
                        title="รอบปัจจุบัน"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleExportRoundExcel}
              disabled={exportingExcel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 border border-slate-200 hover:border-emerald-300 rounded-xl text-[11px] font-bold shadow-2xs transition cursor-pointer disabled:opacity-50"
              title="ส่งออกแบบสรุปสถิติการขาด ลา มาสาย เป็นไฟล์ Excel (.xlsx)"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600" />
              <span>{exportingExcel ? "กำลังสร้าง..." : "ส่งออก Excel"}</span>
            </button>
          </div>
        </div>

        {/* 3 Metrics Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* Metric 1: ลาป่วย+ลากิจ (จำนวนครั้ง) */}
          <div
            className={`p-3.5 rounded-2xl border ${
              is_leave_times_exceeded
                ? "bg-red-50/80 border-red-300"
                : sick_personal_times >= 6
                ? "bg-amber-50/70 border-amber-200"
                : "bg-slate-50/80 border-slate-200/70"
            }`}
          >
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-bold text-slate-700 flex items-center gap-1.5">
                <CalendarCheck className="w-3.5 h-3.5 text-rose-600" />
                ลาป่วย + ลากิจ (ครั้ง)
              </span>
              <span
                className={`font-extrabold ${
                  is_leave_times_exceeded ? "text-red-700" : "text-slate-900"
                }`}
              >
                {sick_personal_times} / {max_leave_times} ครั้ง
              </span>
            </div>
            <div className="w-full h-2 bg-white rounded-full overflow-hidden border border-slate-200/70">
              <div
                className={`h-full rounded-full transition-all ${
                  is_leave_times_exceeded
                    ? "bg-red-600"
                    : sick_personal_times >= 6
                    ? "bg-amber-500"
                    : "bg-rose-500"
                }`}
                style={{ width: `${timesPct}%` }}
              />
            </div>
            <p
              className={`text-[10px] mt-1.5 font-medium ${
                is_leave_times_exceeded ? "text-red-700 font-bold" : "text-slate-500"
              }`}
            >
              {is_leave_times_exceeded
                ? `เกินเกณฑ์ ${sick_personal_times - max_leave_times} ครั้ง • มีผลกับการเลื่อนขั้นเงินเดือน`
                : `ไม่เกิน ${max_leave_times} ครั้ง/รอบ (*เกินนี้มีผลเลื่อนขั้นเงินเดือน)`}
            </p>
          </div>

          {/* Metric 2: ลาป่วย+ลากิจ (จำนวนวัน) */}
          <div
            className={`p-3.5 rounded-2xl border ${
              is_leave_days_exceeded
                ? "bg-red-50/80 border-red-300"
                : sick_personal_days >= 18
                ? "bg-amber-50/70 border-amber-200"
                : "bg-slate-50/80 border-slate-200/70"
            }`}
          >
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-bold text-slate-700 flex items-center gap-1.5">
                <CalendarRange className="w-3.5 h-3.5 text-amber-600" />
                ลาป่วย + ลากิจ (วัน)
              </span>
              <span
                className={`font-extrabold ${
                  is_leave_days_exceeded ? "text-red-700" : "text-slate-900"
                }`}
              >
                {sick_personal_days} / {max_leave_days} วัน
              </span>
            </div>
            <div className="w-full h-2 bg-white rounded-full overflow-hidden border border-slate-200/70">
              <div
                className={`h-full rounded-full transition-all ${
                  is_leave_days_exceeded
                    ? "bg-red-600"
                    : sick_personal_days >= 18
                    ? "bg-amber-500"
                    : "bg-amber-500"
                }`}
                style={{ width: `${daysPct}%` }}
              />
            </div>
            <p
              className={`text-[10px] mt-1.5 font-medium ${
                is_leave_days_exceeded ? "text-red-700 font-bold" : "text-slate-500"
              }`}
            >
              {is_leave_days_exceeded
                ? `เกินเกณฑ์ ${sick_personal_days - max_leave_days} วัน • มีผลกับการเลื่อนขั้นเงินเดือน`
                : `ไม่เกิน ${max_leave_days} วัน/รอบ (*เกินนี้มีผลเลื่อนขั้นเงินเดือน)`}
            </p>
          </div>

          {/* Metric 3: มาสาย (จำนวนครั้ง) */}
          <div
            className={`p-3.5 rounded-2xl border ${
              is_late_exceeded
                ? "bg-red-50/80 border-red-300"
                : late_count >= 7
                ? "bg-amber-50/70 border-amber-200"
                : "bg-slate-50/80 border-slate-200/70"
            }`}
          >
            <div className="flex items-center justify-between text-xs mb-1.5 gap-1">
              <span className="font-bold text-slate-700 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-indigo-600" />
                มาสาย (ครั้ง)
              </span>
              <div className="flex items-center gap-1.5">
                {canEditLate && (
                  <button
                    type="button"
                    disabled={savingLate || late_count <= 0}
                    onClick={() => handleAdjustLate(-1)}
                    className="w-5 h-5 rounded-md bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 flex items-center justify-center disabled:opacity-40 cursor-pointer"
                    title="ลดจำนวนครั้งมาสาย"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                )}
                <span
                  className={`font-extrabold ${
                    is_late_exceeded ? "text-red-700" : "text-slate-900"
                  }`}
                >
                  {late_count} / {max_late_times} ครั้ง
                </span>
                {canEditLate && (
                  <button
                    type="button"
                    disabled={savingLate}
                    onClick={() => handleAdjustLate(1)}
                    className="w-5 h-5 rounded-md bg-red-800 hover:bg-red-900 text-white flex items-center justify-center disabled:opacity-40 cursor-pointer"
                    title="เพิ่มจำนวนครั้งมาสาย"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
            <div className="w-full h-2 bg-white rounded-full overflow-hidden border border-slate-200/70">
              <div
                className={`h-full rounded-full transition-all ${
                  is_late_exceeded
                    ? "bg-red-600"
                    : late_count >= 7
                    ? "bg-amber-500"
                    : "bg-indigo-500"
                }`}
                style={{ width: `${latePct}%` }}
              />
            </div>
            <p
              className={`text-[10px] mt-1.5 font-medium ${
                is_late_exceeded ? "text-red-700 font-bold" : "text-slate-500"
              }`}
            >
              {is_late_exceeded
                ? `เกินเกณฑ์ ${late_count - max_late_times} ครั้ง • มีผลกับการเลื่อนขั้นเงินเดือน`
                : `ไม่เกิน ${max_late_times} ครั้ง/รอบ (*เกินนี้มีผลเลื่อนขั้นเงินเดือน)`}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
