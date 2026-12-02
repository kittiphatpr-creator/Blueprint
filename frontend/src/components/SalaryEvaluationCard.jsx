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
 * ดีไซน์ขนาดใหญ่ คมชัด อ่านง่าย พร้อมตัวเลข KPI เด่นชัดและแถบแจ้งเตือนเมื่อเกินเกณฑ์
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

  return (
    <div
      className={`bg-white rounded-3xl border shadow-sm overflow-hidden transition-all ${
        has_salary_impact
          ? "border-red-400 ring-4 ring-red-500/15"
          : "border-slate-200/90"
      }`}
    >
      {/* Top Red Alert Banner when exceeded */}
      {has_salary_impact && (
        <div className="bg-gradient-to-r from-red-800 via-rose-700 to-red-800 text-white px-5 sm:px-7 py-4 sm:py-5 flex items-start gap-4">
          <div className="p-2.5 bg-white/15 rounded-2xl shrink-0 mt-0.5 shadow-inner">
            <ShieldAlert className="w-7 h-7 text-amber-300" />
          </div>
          <div className="space-y-1.5">
            <p className="text-base sm:text-lg font-black tracking-tight">
              แจ้งเตือนเกินเกณฑ์รอบประเมินเงินเดือน — ถ้าเกินนี้มีผลกับการเลื่อนขั้นเงินเดือน
            </p>
            <ul className="text-xs sm:text-sm text-red-100 space-y-1 list-disc pl-5">
              {is_leave_exceeded && (
                <li>
                  <strong>ลาป่วย + ลากิจส่วนตัว</strong> ใน{roundStats.label} รวมเป็น{" "}
                  <strong className="text-amber-200">
                    {sick_personal_times} ครั้ง / {sick_personal_days} วัน
                  </strong>{" "}
                  (เกณฑ์ต้องไม่เกิน {max_leave_times} ครั้ง / {max_leave_days} วัน)
                </li>
              )}
              {is_late_exceeded && (
                <li>
                  <strong>การมาสาย</strong> ใน{roundStats.label} รวมเป็น{" "}
                  <strong className="text-amber-200">{late_count} ครั้ง</strong> (เกณฑ์ต้องไม่เกิน{" "}
                  {max_late_times} ครั้ง)
                </li>
              )}
            </ul>
          </div>
        </div>
      )}

      <div className={compact ? "p-5 sm:p-6 space-y-5" : "p-6 sm:p-7 space-y-6"}>
        {/* Header Bar */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div className="flex items-start gap-3.5">
            <div
              className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center shrink-0 shadow-md ${
                has_salary_impact
                  ? "bg-gradient-to-br from-red-600 to-rose-800 text-white shadow-red-900/25"
                  : "bg-gradient-to-br from-red-800 to-slate-900 text-white shadow-red-900/20"
              }`}
            >
              <TrendingUp className="w-6 h-6 sm:w-7 sm:h-7" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
                  เกณฑ์ประเมินเลื่อนขั้นเงินเดือน (รอบ 6 เดือน)
                </h2>
                {has_salary_impact ? (
                  <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-extrabold bg-red-100 text-red-800 border border-red-300 px-3 py-1 rounded-full">
                    <AlertTriangle className="w-4 h-4" />
                    เกินเกณฑ์ • มีผลเลื่อนขั้นเงินเดือน
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-3 py-1 rounded-full">
                    <CheckCircle2 className="w-4 h-4" />
                    อยู่ในเกณฑ์ปกติ
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm font-semibold text-slate-600 mt-1.5 flex items-center gap-2">
                <CalendarRange className="w-4 h-4 text-red-700 shrink-0" />
                <span>{evalData.fiscal_year_label}</span>
              </p>
            </div>
          </div>

          {/* Round Switcher + Prominent Export Excel */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex p-1.5 bg-slate-100 rounded-2xl border border-slate-200/80">
              {[1, 2].map((r) => {
                const info = evalData.rounds?.[r];
                const isSelected = selectedRound === r;
                const isCurrent = evalData.current_round === r;
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setSelectedRound(r)}
                    className={`px-3.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                      isSelected
                        ? "bg-red-800 text-white shadow-sm"
                        : "text-slate-600 hover:text-slate-900 hover:bg-white/60"
                    }`}
                  >
                    <span>{info?.shortLabel || `รอบที่ ${r}`}</span>
                    {isCurrent && (
                      <span
                        className={`w-2 h-2 rounded-full ${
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
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl text-xs sm:text-sm font-bold shadow-md shadow-emerald-900/15 hover:shadow-lg transition-all cursor-pointer disabled:opacity-50"
              title="ส่งออกแบบสรุปสถิติการขาด ลา มาสาย เป็นไฟล์ Excel (.xlsx)"
            >
              <Download className="w-4 h-4" />
              <span>{exportingExcel ? "กำลังสร้าง..." : "ส่งออก Excel"}</span>
            </button>
          </div>
        </div>

        {/* 3 Large Executive KPI Metric Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5">
          {/* Card 1: ลาป่วย + ลากิจ (จำนวนครั้ง) */}
          <div
            className={`p-5 sm:p-6 rounded-2xl border-2 transition-all flex flex-col justify-between ${
              is_leave_times_exceeded
                ? "bg-gradient-to-br from-red-50 to-rose-50/70 border-red-400 shadow-sm"
                : sick_personal_times >= 6
                ? "bg-gradient-to-br from-amber-50/80 to-white border-amber-300"
                : "bg-gradient-to-br from-rose-50/40 to-white border-slate-200/80 hover:border-rose-200"
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-3">
                <div
                  className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                    is_leave_times_exceeded
                      ? "bg-red-600 text-white"
                      : "bg-rose-100 text-rose-700"
                  }`}
                >
                  <CalendarCheck className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm sm:text-base font-extrabold text-slate-900 leading-tight">
                    ลาป่วย + ลากิจ
                  </p>
                  <p className="text-xs font-semibold text-slate-500">นับตามจำนวนครั้ง</p>
                </div>
              </div>

              <span
                className={`text-xs font-bold px-2.5 py-1 rounded-xl shrink-0 ${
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

            <div className="flex items-baseline gap-2 mb-3">
              <span
                className={`text-4xl sm:text-5xl font-black tracking-tight leading-none ${
                  is_leave_times_exceeded ? "text-red-700" : "text-slate-900"
                }`}
              >
                {sick_personal_times}
              </span>
              <span className="text-base sm:text-lg font-bold text-slate-400">
                / {max_leave_times} ครั้ง
              </span>
            </div>

            <div className="w-full h-3.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200/70">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  is_leave_times_exceeded
                    ? "bg-gradient-to-r from-red-600 to-rose-700"
                    : sick_personal_times >= 6
                    ? "bg-gradient-to-r from-amber-500 to-orange-500"
                    : "bg-gradient-to-r from-rose-500 to-pink-500"
                }`}
                style={{ width: `${timesPct}%` }}
              />
            </div>

            <p
              className={`text-xs mt-3 leading-relaxed ${
                is_leave_times_exceeded
                  ? "text-red-700 font-extrabold"
                  : "text-slate-600 font-medium"
              }`}
            >
              {is_leave_times_exceeded
                ? "⚠️ เกินเกณฑ์ที่กำหนด — มีผลกับการเลื่อนขั้นเงินเดือน"
                : `ไม่เกิน ${max_leave_times} ครั้ง/รอบ (*ถ้าเกินนี้มีผลกับการเลื่อนขั้นเงินเดือน)`}
            </p>
          </div>

          {/* Card 2: ลาป่วย + ลากิจ (จำนวนวัน) */}
          <div
            className={`p-5 sm:p-6 rounded-2xl border-2 transition-all flex flex-col justify-between ${
              is_leave_days_exceeded
                ? "bg-gradient-to-br from-red-50 to-rose-50/70 border-red-400 shadow-sm"
                : sick_personal_days >= 18
                ? "bg-gradient-to-br from-amber-50/80 to-white border-amber-300"
                : "bg-gradient-to-br from-amber-50/40 to-white border-slate-200/80 hover:border-amber-200"
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-3">
                <div
                  className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                    is_leave_days_exceeded
                      ? "bg-red-600 text-white"
                      : "bg-amber-100 text-amber-700"
                  }`}
                >
                  <CalendarRange className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm sm:text-base font-extrabold text-slate-900 leading-tight">
                    ลาป่วย + ลากิจ
                  </p>
                  <p className="text-xs font-semibold text-slate-500">นับตามจำนวนวัน</p>
                </div>
              </div>

              <span
                className={`text-xs font-bold px-2.5 py-1 rounded-xl shrink-0 ${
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

            <div className="flex items-baseline gap-2 mb-3">
              <span
                className={`text-4xl sm:text-5xl font-black tracking-tight leading-none ${
                  is_leave_days_exceeded ? "text-red-700" : "text-slate-900"
                }`}
              >
                {sick_personal_days}
              </span>
              <span className="text-base sm:text-lg font-bold text-slate-400">
                / {max_leave_days} วัน
              </span>
            </div>

            <div className="w-full h-3.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200/70">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  is_leave_days_exceeded
                    ? "bg-gradient-to-r from-red-600 to-rose-700"
                    : "bg-gradient-to-r from-amber-500 to-orange-500"
                }`}
                style={{ width: `${daysPct}%` }}
              />
            </div>

            <p
              className={`text-xs mt-3 leading-relaxed ${
                is_leave_days_exceeded
                  ? "text-red-700 font-extrabold"
                  : "text-slate-600 font-medium"
              }`}
            >
              {is_leave_days_exceeded
                ? "⚠️ เกินเกณฑ์ที่กำหนด — มีผลกับการเลื่อนขั้นเงินเดือน"
                : `ไม่เกิน ${max_leave_days} วัน/รอบ (*ถ้าเกินนี้มีผลกับการเลื่อนขั้นเงินเดือน)`}
            </p>
          </div>

          {/* Card 3: การมาสาย (จำนวนครั้ง) */}
          <div
            className={`p-5 sm:p-6 rounded-2xl border-2 transition-all flex flex-col justify-between ${
              is_late_exceeded
                ? "bg-gradient-to-br from-red-50 to-rose-50/70 border-red-400 shadow-sm"
                : late_count >= 7
                ? "bg-gradient-to-br from-amber-50/80 to-white border-amber-300"
                : "bg-gradient-to-br from-indigo-50/40 to-white border-slate-200/80 hover:border-indigo-200"
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-3">
                <div
                  className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                    is_late_exceeded
                      ? "bg-red-600 text-white"
                      : "bg-indigo-100 text-indigo-700"
                  }`}
                >
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm sm:text-base font-extrabold text-slate-900 leading-tight">
                    การมาสาย
                  </p>
                  <p className="text-xs font-semibold text-slate-500">นับตามจำนวนครั้ง</p>
                </div>
              </div>

              <span
                className={`text-xs font-bold px-2.5 py-1 rounded-xl shrink-0 ${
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

            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-baseline gap-2">
                <span
                  className={`text-4xl sm:text-5xl font-black tracking-tight leading-none ${
                    is_late_exceeded ? "text-red-700" : "text-slate-900"
                  }`}
                >
                  {late_count}
                </span>
                <span className="text-base sm:text-lg font-bold text-slate-400">
                  / {max_late_times} ครั้ง
                </span>
              </div>

              {canEditLate && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={savingLate || late_count <= 0}
                    onClick={() => handleAdjustLate(-1)}
                    className="w-9 h-9 rounded-xl bg-white border-2 border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-slate-700 flex items-center justify-center disabled:opacity-40 transition cursor-pointer shadow-2xs"
                    title="ลดจำนวนครั้งมาสาย"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={savingLate}
                    onClick={() => handleAdjustLate(1)}
                    className="w-9 h-9 rounded-xl bg-red-800 hover:bg-red-900 text-white flex items-center justify-center disabled:opacity-40 transition cursor-pointer shadow-sm"
                    title="เพิ่มจำนวนครั้งมาสาย"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            <div className="w-full h-3.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200/70">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  is_late_exceeded
                    ? "bg-gradient-to-r from-red-600 to-rose-700"
                    : late_count >= 7
                    ? "bg-gradient-to-r from-amber-500 to-orange-500"
                    : "bg-gradient-to-r from-indigo-500 to-violet-500"
                }`}
                style={{ width: `${latePct}%` }}
              />
            </div>

            <p
              className={`text-xs mt-3 leading-relaxed ${
                is_late_exceeded
                  ? "text-red-700 font-extrabold"
                  : "text-slate-600 font-medium"
              }`}
            >
              {is_late_exceeded
                ? "⚠️ เกินเกณฑ์ที่กำหนด — มีผลกับการเลื่อนขั้นเงินเดือน"
                : `ไม่เกิน ${max_late_times} ครั้ง/รอบ (*ถ้าเกินนี้มีผลกับการเลื่อนขั้นเงินเดือน)`}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
