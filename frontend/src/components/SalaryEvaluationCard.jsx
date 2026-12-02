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
  ShieldAlert,
} from "lucide-react";

/**
 * การ์ดแสดงเกณฑ์การประเมินเลื่อนขั้นเงินเดือน (รอบละ 6 เดือน ใน 1 ปีงบประมาณ 1 ต.ค. - 30 ก.ย.)
 * ขนาดกำลังพอดี กระชับ อ่านง่าย ไม่ตัดคำแปลกๆ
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

  const remainTimes = Math.max(0, max_leave_times - sick_personal_times);
  const remainDays = Math.max(0, max_leave_days - sick_personal_days);
  const remainLate = Math.max(0, max_late_times - late_count);

  const prevShort = String(evalData.fiscal_year_be - 1).slice(-2);
  const currShort = String(evalData.fiscal_year_be).slice(-2);
  const roundLabels = {
    1: `รอบ 1 (ต.ค.${prevShort}–มี.ค.${currShort})`,
    2: `รอบ 2 (เม.ย.${currShort}–ก.ย.${currShort})`,
  };

  return (
    <div
      className={`bg-white rounded-2xl border shadow-xs overflow-hidden transition-all ${
        has_salary_impact
          ? "border-red-400 ring-2 ring-red-500/15"
          : "border-slate-200/80"
      }`}
    >
      {/* Top Red Alert Banner when exceeded */}
      {has_salary_impact && (
        <div className="bg-gradient-to-r from-red-700 via-rose-700 to-red-800 text-white px-4 sm:px-5 py-3 flex items-start gap-3">
          <div className="p-1.5 bg-white/15 rounded-xl shrink-0 mt-0.5">
            <ShieldAlert className="w-5 h-5 text-amber-300" />
          </div>
          <div className="space-y-0.5 text-xs sm:text-sm">
            <p className="font-extrabold tracking-tight">
              แจ้งเตือนเกินเกณฑ์รอบประเมินเงินเดือน — ถ้าเกินนี้มีผลกับการเลื่อนขั้นเงินเดือน
            </p>
            <ul className="text-[11px] sm:text-xs text-red-100 space-y-0.5 list-disc pl-4">
              {is_leave_exceeded && (
                <li>
                  <strong>ลาป่วย + ลากิจส่วนตัว</strong> ใน{roundStats.label} รวมเป็น{" "}
                  <strong className="text-amber-200">
                    {sick_personal_times} ครั้ง / {sick_personal_days} วัน
                  </strong>{" "}
                  (เกณฑ์ไม่เกิน {max_leave_times} ครั้ง / {max_leave_days} วัน)
                </li>
              )}
              {is_late_exceeded && (
                <li>
                  <strong>การมาสาย</strong> ใน{roundStats.label} รวมเป็น{" "}
                  <strong className="text-amber-200">{late_count} ครั้ง</strong> (เกณฑ์ไม่เกิน{" "}
                  {max_late_times} ครั้ง)
                </li>
              )}
            </ul>
          </div>
        </div>
      )}

      <div className={compact ? "p-4 sm:p-5 space-y-4" : "p-5 space-y-4"}>
        {/* Header Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-xs ${
                has_salary_impact
                  ? "bg-gradient-to-br from-red-600 to-rose-800 text-white"
                  : "bg-gradient-to-br from-red-800 to-slate-900 text-white"
              }`}
            >
              <TrendingUp className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900 tracking-tight">
                  เกณฑ์ประเมินเลื่อนขั้นเงินเดือน (รอบ 6 เดือน)
                </h2>
                {has_salary_impact ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-red-100 text-red-800 border border-red-200 px-2.5 py-0.5 rounded-full whitespace-nowrap">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    เกินเกณฑ์ • มีผลเลื่อนขั้น
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 rounded-full whitespace-nowrap">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    อยู่ในเกณฑ์ปกติ
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5">
                <CalendarRange className="w-3.5 h-3.5 text-red-700 shrink-0" />
                <span>{evalData.fiscal_year_label}</span>
              </p>
            </div>
          </div>

          {/* Round Switcher + Export Excel (Single Clean Row) */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex p-1 bg-slate-100 rounded-xl border border-slate-200/80">
              {[1, 2].map((r) => {
                const isSelected = selectedRound === r;
                const isCurrent = evalData.current_round === r;
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setSelectedRound(r)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                      isSelected
                        ? "bg-red-800 text-white shadow-2xs"
                        : "text-slate-600 hover:text-slate-900 hover:bg-white/60"
                    }`}
                  >
                    <span>{roundLabels[r]}</span>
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
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap"
              title="ส่งออกแบบสรุปสถิติการขาด ลา มาสาย เป็นไฟล์ Excel (.xlsx)"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{exportingExcel ? "กำลังสร้าง..." : "ส่งออก Excel"}</span>
            </button>
          </div>
        </div>

        {/* 3 Balanced Medium Metric Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {/* Card 1: ลาป่วย + ลากิจ (ครั้ง) */}
          <div
            className={`p-4 rounded-2xl border transition-all flex flex-col justify-between ${
              is_leave_times_exceeded
                ? "bg-red-50/70 border-red-300"
                : sick_personal_times >= 6
                ? "bg-amber-50/60 border-amber-200"
                : "bg-slate-50/70 border-slate-200/80 hover:border-rose-200"
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                    is_leave_times_exceeded
                      ? "bg-red-600 text-white"
                      : "bg-rose-100 text-rose-700"
                  }`}
                >
                  <CalendarCheck className="w-4 h-4" />
                </div>
                <span className="text-xs sm:text-sm font-bold text-slate-800 whitespace-nowrap truncate">
                  ลาป่วย + ลากิจ (ครั้ง)
                </span>
              </div>

              <span
                className={`text-[11px] font-bold px-2 py-0.5 rounded-lg shrink-0 whitespace-nowrap ${
                  is_leave_times_exceeded
                    ? "bg-red-600 text-white"
                    : "bg-rose-100/80 text-rose-800"
                }`}
              >
                {is_leave_times_exceeded
                  ? `เกิน ${sick_personal_times - max_leave_times} ครั้ง`
                  : `เหลือ ${remainTimes} ครั้ง`}
              </span>
            </div>

            <div className="flex items-baseline gap-1.5 mb-2.5">
              <span
                className={`text-2xl sm:text-3xl font-black tracking-tight leading-none ${
                  is_leave_times_exceeded ? "text-red-700" : "text-slate-900"
                }`}
              >
                {sick_personal_times}
              </span>
              <span className="text-sm font-bold text-slate-400">
                / {max_leave_times} ครั้ง
              </span>
            </div>

            <div className="w-full h-2.5 bg-white rounded-full overflow-hidden border border-slate-200/70">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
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
              className={`text-[11px] mt-2 leading-snug ${
                is_leave_times_exceeded
                  ? "text-red-700 font-bold"
                  : "text-slate-500"
              }`}
            >
              {is_leave_times_exceeded
                ? "⚠️ เกินเกณฑ์ — มีผลกับการเลื่อนขั้นเงินเดือน"
                : `ไม่เกิน ${max_leave_times} ครั้ง/รอบ (*เกินนี้มีผลเลื่อนขั้นเงินเดือน)`}
            </p>
          </div>

          {/* Card 2: ลาป่วย + ลากิจ (วัน) */}
          <div
            className={`p-4 rounded-2xl border transition-all flex flex-col justify-between ${
              is_leave_days_exceeded
                ? "bg-red-50/70 border-red-300"
                : sick_personal_days >= 18
                ? "bg-amber-50/60 border-amber-200"
                : "bg-slate-50/70 border-slate-200/80 hover:border-amber-200"
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                    is_leave_days_exceeded
                      ? "bg-red-600 text-white"
                      : "bg-amber-100 text-amber-700"
                  }`}
                >
                  <CalendarRange className="w-4 h-4" />
                </div>
                <span className="text-xs sm:text-sm font-bold text-slate-800 whitespace-nowrap truncate">
                  ลาป่วย + ลากิจ (วัน)
                </span>
              </div>

              <span
                className={`text-[11px] font-bold px-2 py-0.5 rounded-lg shrink-0 whitespace-nowrap ${
                  is_leave_days_exceeded
                    ? "bg-red-600 text-white"
                    : "bg-amber-100/80 text-amber-800"
                }`}
              >
                {is_leave_days_exceeded
                  ? `เกิน ${sick_personal_days - max_leave_days} วัน`
                  : `เหลือ ${remainDays} วัน`}
              </span>
            </div>

            <div className="flex items-baseline gap-1.5 mb-2.5">
              <span
                className={`text-2xl sm:text-3xl font-black tracking-tight leading-none ${
                  is_leave_days_exceeded ? "text-red-700" : "text-slate-900"
                }`}
              >
                {sick_personal_days}
              </span>
              <span className="text-sm font-bold text-slate-400">
                / {max_leave_days} วัน
              </span>
            </div>

            <div className="w-full h-2.5 bg-white rounded-full overflow-hidden border border-slate-200/70">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  is_leave_days_exceeded ? "bg-red-600" : "bg-amber-500"
                }`}
                style={{ width: `${daysPct}%` }}
              />
            </div>

            <p
              className={`text-[11px] mt-2 leading-snug ${
                is_leave_days_exceeded
                  ? "text-red-700 font-bold"
                  : "text-slate-500"
              }`}
            >
              {is_leave_days_exceeded
                ? "⚠️ เกินเกณฑ์ — มีผลกับการเลื่อนขั้นเงินเดือน"
                : `ไม่เกิน ${max_leave_days} วัน/รอบ (*เกินนี้มีผลเลื่อนขั้นเงินเดือน)`}
            </p>
          </div>

          {/* Card 3: การมาสาย (ครั้ง) */}
          <div
            className={`p-4 rounded-2xl border transition-all flex flex-col justify-between ${
              is_late_exceeded
                ? "bg-red-50/70 border-red-300"
                : late_count >= 7
                ? "bg-amber-50/60 border-amber-200"
                : "bg-slate-50/70 border-slate-200/80 hover:border-indigo-200"
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                    is_late_exceeded
                      ? "bg-red-600 text-white"
                      : "bg-indigo-100 text-indigo-700"
                  }`}
                >
                  <Clock className="w-4 h-4" />
                </div>
                <span className="text-xs sm:text-sm font-bold text-slate-800 whitespace-nowrap truncate">
                  การมาสาย (ครั้ง)
                </span>
              </div>

              <span
                className={`text-[11px] font-bold px-2 py-0.5 rounded-lg shrink-0 whitespace-nowrap ${
                  is_late_exceeded
                    ? "bg-red-600 text-white"
                    : "bg-indigo-100/80 text-indigo-800"
                }`}
              >
                {is_late_exceeded
                  ? `เกิน ${late_count - max_late_times} ครั้ง`
                  : `เหลือ ${remainLate} ครั้ง`}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 mb-2.5">
              <div className="flex items-baseline gap-1.5">
                <span
                  className={`text-2xl sm:text-3xl font-black tracking-tight leading-none ${
                    is_late_exceeded ? "text-red-700" : "text-slate-900"
                  }`}
                >
                  {late_count}
                </span>
                <span className="text-sm font-bold text-slate-400">
                  / {max_late_times} ครั้ง
                </span>
              </div>

              {canEditLate && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={savingLate || late_count <= 0}
                    onClick={() => handleAdjustLate(-1)}
                    className="w-7 h-7 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 flex items-center justify-center disabled:opacity-40 transition cursor-pointer"
                    title="ลดจำนวนครั้งมาสาย"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={savingLate}
                    onClick={() => handleAdjustLate(1)}
                    className="w-7 h-7 rounded-lg bg-red-800 hover:bg-red-900 text-white flex items-center justify-center disabled:opacity-40 transition cursor-pointer"
                    title="เพิ่มจำนวนครั้งมาสาย"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            <div className="w-full h-2.5 bg-white rounded-full overflow-hidden border border-slate-200/70">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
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
              className={`text-[11px] mt-2 leading-snug ${
                is_late_exceeded
                  ? "text-red-700 font-bold"
                  : "text-slate-500"
              }`}
            >
              {is_late_exceeded
                ? "⚠️ เกินเกณฑ์ — มีผลกับการเลื่อนขั้นเงินเดือน"
                : `ไม่เกิน ${max_late_times} ครั้ง/รอบ (*เกินนี้มีผลเลื่อนขั้นเงินเดือน)`}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
