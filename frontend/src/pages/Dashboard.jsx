import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { dashboardService } from "../services/dashboardService";
import StatCard from "../components/StatCard";
import LeaveBalanceCard from "../components/LeaveBalanceCard";
import AdjustLeaveBalanceModal from "../components/AdjustLeaveBalanceModal";
import SalaryEvaluationCard from "../components/SalaryEvaluationCard";
import UserAvatar from "../components/UserAvatar";
import { LeaveStatusBadge } from "../components/Badge";
import { formatThaiDate, formatThaiDateTime } from "../utils/dateUtils";
import { ROLES, canApproveLeaves, canViewAllEmployees } from "../utils/permissions";
import {
  Users,
  Clock,
  CheckCircle2,
  XCircle,
  FilePlus2,
  Calendar,
  BellRing,
  Building,
  ArrowUpRight,
  UserCheck,
  Megaphone,
  Paperclip,
  SlidersHorizontal,
} from "lucide-react";

export default function Dashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isAdjustModalOpen, setIsAdjustModalOpen] = useState(false);

  useEffect(() => {
    async function loadDashboard() {
      try {
        const res = await dashboardService.getDashboardSummary();
        setData(res);
      } catch (err) {
        console.error("Error loading dashboard", err);
      } finally {
        setLoading(false);
      }
    }
    loadDashboard();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="w-10 h-10 border-4 border-red-800 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  const role = user?.role;
  const isApprover = canApproveLeaves(role);

  return (
    <div className="space-y-6 pb-12">
      {/* Top Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-red-950 via-red-900 to-slate-900 text-white p-6 sm:p-8 shadow-xl shadow-red-950/20 border border-red-800/30 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        {/* Background glow effects */}
        <div className="absolute -top-24 -left-24 w-72 h-72 bg-red-600/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -right-24 w-72 h-72 bg-slate-700/30 rounded-full blur-3xl pointer-events-none" />

        <div className="relative flex items-center gap-4 sm:gap-6 z-10">
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-white/95 p-2 shadow-lg shadow-black/20 flex items-center justify-center shrink-0 border border-white/40 transition-transform hover:scale-105 duration-300">
            <img
              src="/logo.png"
              alt="ตราคณะวิศวกรรมศาสตร์และเทคโนโลยีอุตสาหกรรม มหาวิทยาลัยกาฬสินธุ์"
              className="w-full h-full object-contain"
            />
          </div>
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-xs font-medium text-red-100 mb-2 shadow-xs">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>{user?.department_name || "คณะวิศวกรรมศาสตร์และเทคโนโลยีอุตสาหกรรม"}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl lg:text-3xl font-bold text-white tracking-normal leading-snug drop-shadow-sm font-['Prompt',sans-serif]">
              {user?.full_name || "อาจารย์ / บุคลากร"}
            </h1>
            <p className="text-xs sm:text-sm text-red-100/80 font-normal mt-1 leading-relaxed">
              ยินดีต้อนรับสู่ระบบสารสนเทศบุคลากรและระบบการลางานออนไลน์ มหาวิทยาลัยกาฬสินธุ์
            </p>
          </div>
        </div>

        {/* Quick Action Buttons */}
        <div className="relative flex flex-wrap gap-2.5 z-10">
          <Link
            to="/leave-request"
            className="flex items-center gap-2 px-4 py-2.5 bg-white text-red-900 hover:bg-red-50 font-bold rounded-xl text-sm shadow-md transition transform active:scale-95"
          >
            <FilePlus2 className="w-4 h-4" />
            ยื่นขอลาออนไลน์
          </Link>
          {isApprover && (
            <Link
              to="/leave-approval"
              className="flex items-center gap-2 px-4 py-2.5 bg-red-700/80 hover:bg-red-700 text-white font-semibold rounded-xl text-sm border border-red-500/30 transition shadow-xs"
            >
              <CheckCircle2 className="w-4 h-4" />
              อนุมัติการลา
            </Link>
          )}
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {canViewAllEmployees(role) && (
          <StatCard
            title={role === ROLES.HEAD ? "บุคลากรในสาขาวิชา" : "บุคลากรทั้งหมด"}
            value={data?.total_employees || 0}
            subtitle={role === ROLES.HEAD ? "ในสังกัดของคุณ" : "อาจารย์และเจ้าหน้าที่"}
            icon={Users}
            color="red"
          />
        )}

        <StatCard
          title={isApprover ? "คำขอลาที่รออนุมัติ" : "คำขอลาของคุณ (รออนุมัติ)"}
          value={data?.leave_pending || 0}
          subtitle="รายการที่รอดำเนินการ"
          icon={Clock}
          color="amber"
        />

        <StatCard
          title="คำขอที่อนุมัติแล้ว"
          value={data?.leave_approved || 0}
          subtitle="ประจำปีปัจจุบัน"
          icon={CheckCircle2}
          color="emerald"
        />

        <StatCard
          title="คำขอที่ไม่อนุมัติ"
          value={data?.leave_rejected || 0}
          subtitle="ประจำปีปัจจุบัน"
          icon={XCircle}
          color="rose"
        />
      </div>

      {/* Leave Balances Section */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">วันลาคงเหลือของคุณ (ประจำปี {new Date().getFullYear() + 543})</h2>
            <p className="text-xs text-slate-600">ยอดวันลาตามระเบียบคณะวิศวกรรมศาสตร์</p>
          </div>
          <div className="flex items-center gap-2">
            {(user?.role === "admin" || user?.role === "head" || user?.role === "staff") && (
              <button
                type="button"
                onClick={() => setIsAdjustModalOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2 sm:px-4.5 sm:py-2.5 text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-red-900 via-red-800 to-red-700 hover:from-red-950 hover:to-red-800 rounded-xl shadow-md shadow-red-900/25 hover:shadow-lg hover:shadow-red-900/35 hover:-translate-y-0.5 active:translate-y-0 active:scale-95 transition-all duration-200 cursor-pointer border border-white/20"
                title="ปรับปรุงหรือเพิ่มยอดวันลาสำหรับ 3 ประเภทหลัก"
              >
                <SlidersHorizontal className="w-4 h-4 text-amber-300 shrink-0" />
                <span>ปรับเพิ่มวันลา</span>
              </button>
            )}
            <Link
              to="/leave-history"
              className="text-xs font-semibold text-red-800 hover:text-red-900 flex items-center gap-1"
            >
              ดูประวัติทั้งหมด <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {data?.my_balances?.map((balance) => (
            <LeaveBalanceCard key={balance.leave_type_id} balance={balance} />
          ))}
        </div>
      </div>

      {/* Salary Evaluation (6-Month Fiscal Round Tracker & Alerts) */}
      {data?.salary_evaluation && (
        <SalaryEvaluationCard
          evaluation={data.salary_evaluation}
          canEditLate={user?.role === "admin" || user?.role === "head" || user?.role === "staff"}
          onUpdated={(updatedEval) =>
            setData((prev) => (prev ? { ...prev, salary_evaluation: updatedEval } : prev))
          }
        />
      )}

      {/* Modal: ปรับสิทธิ์วันลา */}
      <AdjustLeaveBalanceModal
        isOpen={isAdjustModalOpen}
        onClose={() => setIsAdjustModalOpen(false)}
        userId={user?.id}
        userName={user?.full_name}
        currentBalances={data?.my_balances || []}
        onSuccess={async () => {
          const res = await dashboardService.getDashboardSummary();
          setData(res);
        }}
      />

      {/* Grid Content: Leaves Today & Recent Activities */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Leaves Today & Recent Requests */}
        <div className="lg:col-span-2 space-y-6">
          {/* Who is on leave today */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-red-50 text-red-800">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">บุคลากรที่กำลังลางานวันนี้</h3>
                  <p className="text-xs text-slate-600">ประจำวันที่ {formatThaiDate(new Date())}</p>
                </div>
              </div>
              <Link to="/leave-calendar" className="text-xs font-semibold text-red-800 hover:underline">
                เปิดปฏิทินการลา
              </Link>
            </div>

            {data?.leaves_today?.length === 0 ? (
              <div className="p-6 text-center text-slate-600 text-sm bg-slate-50 rounded-xl border border-slate-100">
                ไม่มีบุคลากรลางานในวันนี้ ทุกคนปฏิบัติหน้าที่ตามปกติ ✨
              </div>
            ) : (
              <div className="space-y-3">
                {data?.leaves_today?.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 border border-slate-100"
                  >
                    <div className="flex items-center gap-3">
                      <UserAvatar
                        src={item.profile_image || (item.email ? localStorage.getItem("profile_avatar_" + item.email.toLowerCase()) : null)}
                        name={item.full_name}
                        size="md"
                      />
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{item.full_name}</p>
                        <p className="text-xs text-slate-600">
                          {item.department_name || item.position} • {item.leave_type_name}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-xs font-semibold text-slate-700 bg-white px-2.5 py-1 rounded-lg border border-slate-200">
                        {formatThaiDate(item.start_date, true)} - {formatThaiDate(item.end_date, true)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Recent Leave Requests */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">
                {isApprover ? "คำขอล่าสุดในระบบ" : "ประวัติการขอล่าสุดของคุณ"}
              </h3>
              <Link
                to={isApprover ? "/leave-approval" : "/leave-history"}
                className="text-xs font-semibold text-red-800 hover:underline flex items-center gap-1"
              >
                ดูทั้งหมด <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {data?.recent_leaves?.length === 0 ? (
              <div className="p-6 text-center text-slate-600 text-sm bg-slate-50 rounded-xl border border-slate-100">
                ยังไม่มีรายการขอลางานล่าสุด
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 text-xs font-semibold text-slate-600 uppercase">
                      <th className="pb-3">ผู้ยื่นคำขอ</th>
                      <th className="pb-3">ประเภท</th>
                      <th className="pb-3">ช่วงวันที่ลา</th>
                      <th className="pb-3">จำนวน</th>
                      <th className="pb-3 text-right">สถานะ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {data?.recent_leaves?.map((leave) => (
                      <tr key={leave.id} className="hover:bg-slate-50/50">
                        <td className="py-3 font-medium text-slate-900">
                          {leave.full_name}
                          {leave.department_name && (
                            <span className="block text-xs text-slate-600 font-normal">
                              {leave.department_name}
                            </span>
                          )}
                        </td>
                        <td className="py-3 text-slate-600">{leave.leave_type_name}</td>
                        <td className="py-3 text-slate-600 text-xs">
                          {formatThaiDate(leave.start_date, true)} - {formatThaiDate(leave.end_date, true)}
                        </td>
                        <td className="py-3 font-semibold text-slate-800">{Number(leave.days_count)} วัน</td>
                        <td className="py-3 text-right">
                          <LeaveStatusBadge status={leave.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Right 1 Col: Announcements & Shortcuts */}
        <div className="space-y-6">
          {/* Announcements Widget */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Megaphone className="w-5 h-5 text-red-800" />
                <h3 className="text-base font-bold text-slate-900">ข่าวสารและประกาศ</h3>
              </div>
              <Link to="/announcements" className="text-xs font-semibold text-red-800 hover:underline">
                ทั้งหมด
              </Link>
            </div>

            <div className="space-y-4">
              {data?.recent_announcements?.length === 0 ? (
                <p className="text-sm text-slate-600">ไม่มีประกาศใหม่</p>
              ) : (
                data?.recent_announcements?.map((item) => (
                  <div key={item.id} className="p-3.5 rounded-xl bg-slate-50 hover:bg-slate-100/80 transition-colors">
                    <p className="text-sm font-bold text-slate-900 line-clamp-2">{item.title}</p>
                    <p className="text-xs text-slate-600 mt-1 line-clamp-2">{item.content}</p>
                    <div className="mt-2 text-[11px] text-slate-600 flex items-center justify-between">
                      <span>{item.posted_by_name || "คณะวิศวกรรมศาสตร์"}</span>
                      <div className="flex items-center gap-2">
                        {item.attachment_url && (
                          <span className="inline-flex items-center gap-1 text-amber-700 font-semibold bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200/60">
                            <Paperclip className="w-2.5 h-2.5" />
                            <span>เอกสารแนบ</span>
                          </span>
                        )}
                        <span>{formatThaiDate(item.created_at, true)}</span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Paperless & Services Quick Links */}
          <div className="bg-gradient-to-br from-slate-900 to-slate-800 rounded-2xl text-white p-6 shadow-md">
            <h4 className="text-base font-bold">ระบบบริการ Paperless</h4>
            <p className="text-xs text-slate-300 mt-1">
              ดาวน์โหลดแบบฟอร์ม คำสั่งคณะ และระเบียบข้อบังคับโดยไม่ต้องใช้กระดาษ
            </p>

            <div className="mt-4 space-y-2">
              <Link
                to="/documents"
                className="block p-3 rounded-xl bg-white/10 hover:bg-white/15 backdrop-blur-xs transition text-xs font-medium"
              >
                📁 คลังแบบฟอร์มและเอกสารคณะ
              </Link>
              <Link
                to="/leave-calendar"
                className="block p-3 rounded-xl bg-white/10 hover:bg-white/15 backdrop-blur-xs transition text-xs font-medium"
              >
                📅 ปฏิทินวันลาและการปฏิบัติงาน
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
