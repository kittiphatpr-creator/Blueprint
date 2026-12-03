import { useState, useEffect, useMemo } from "react";
import { leaveService } from "../services/leaveService";
import { useAuth } from "../context/AuthContext";
import { LeaveStatusBadge } from "../components/Badge";
import UserAvatar from "../components/UserAvatar";
import Modal from "../components/Modal";
import OfficialLeaveFormModal from "../components/OfficialLeaveFormModal";
import { formatThaiDate, formatThaiDateTime } from "../utils/dateUtils";
import {
  ClipboardList,
  RefreshCw,
  Search,
  CheckCircle2,
  Clock,
  XCircle,
  Edit3,
  Printer,
  Calendar,
  AlertCircle,
  CheckCircle,
  Send,
  FileCheck2,
  UserCheck,
} from "lucide-react";

export default function LeaveStatusUpdate() {
  const { user } = useAuth();
  const canManageStatus = ["admin", "head", "staff"].includes(user?.role);

  const [scope, setScope] = useState(canManageStatus ? "all" : "me"); // 'all' | 'me'
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [message, setMessage] = useState({ text: "", type: "" });

  // Update Status Modal State
  const [editingReq, setEditingReq] = useState(null);
  const [newStatus, setNewStatus] = useState("approved");
  const [statusNote, setStatusNote] = useState("");
  const [saving, setSaving] = useState(false);

  // Print Modal State
  const [printReq, setPrintReq] = useState(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const data =
        scope === "all" && canManageStatus
          ? await leaveService.getAllLeaveRequests()
          : await leaveService.getMyLeaveRequests();
      setRequests(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Failed to load leave status:", err);
      setRequests([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [scope]);

  const counts = useMemo(() => {
    return {
      all: requests.length,
      pending: requests.filter((r) => r.status === "pending").length,
      approved: requests.filter((r) => r.status === "approved").length,
      rejected: requests.filter((r) => r.status === "rejected").length,
    };
  }, [requests]);

  const filteredRequests = useMemo(() => {
    return requests.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      const code = `eng-lv-${String(r.id).padStart(5, "0")}`;
      return (
        code.includes(q) ||
        (r.full_name || user?.full_name || "").toLowerCase().includes(q) ||
        (r.leave_type_name || "").toLowerCase().includes(q) ||
        (r.department_name || "").toLowerCase().includes(q) ||
        (r.reason || "").toLowerCase().includes(q)
      );
    });
  }, [requests, statusFilter, searchQuery, user]);

  const openUpdateModal = (req) => {
    setEditingReq(req);
    setNewStatus(req.status || "pending");
    setStatusNote(req.reject_reason || "");
  };

  const handleSaveStatus = async (e) => {
    e.preventDefault();
    if (!editingReq || saving) return;

    setSaving(true);
    setMessage({ text: "", type: "" });
    try {
      await leaveService.updateLeaveRequestStatus(editingReq.id, newStatus, statusNote.trim());
      setMessage({
        text: `อัปเดตสถานะคำขอเลขที่ ENG-LV-${String(editingReq.id).padStart(5, "0")} เรียบร้อยแล้ว`,
        type: "success",
      });
      setEditingReq(null);
      await loadData();
    } catch (err) {
      setMessage({
        text: err.response?.data?.message || "เกิดข้อผิดพลาดในการอัปเดตสถานะคำขอ",
        type: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <span className="p-2 bg-red-800 text-white rounded-xl shadow-xs">
              <ClipboardList className="w-5 h-5" />
            </span>
            <span>อัปเดตสถานะคำขอ</span>
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {canManageStatus
              ? "ติดตามความคืบหน้าและปรับอัปเดตสถานะคำขอลางานของบุคลากรแบบเรียลไทม์"
              : "ติดตามสถานะและความคืบหน้าคำขอลางานของคุณในทุกขั้นตอน"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {canManageStatus && (
            <div className="inline-flex p-1 bg-white border border-slate-200 rounded-xl shadow-2xs">
              <button
                type="button"
                onClick={() => setScope("all")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  scope === "all"
                    ? "bg-red-800 text-white shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                คำขอทั้งหมด
              </button>
              <button
                type="button"
                onClick={() => setScope("me")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  scope === "me"
                    ? "bg-red-800 text-white shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                เฉพาะของฉัน
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold shadow-2xs transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>รีเฟรชสถานะ</span>
          </button>
        </div>
      </div>

      {/* Toast Message */}
      {message.text && (
        <div
          className={`p-4 rounded-2xl flex items-center justify-between text-sm ${
            message.type === "success"
              ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
              : "bg-red-50 text-red-800 border border-red-200"
          }`}
        >
          <div className="flex items-center gap-2">
            {message.type === "success" ? (
              <CheckCircle className="w-5 h-5 shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 shrink-0" />
            )}
            <span className="font-semibold">{message.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setMessage({ text: "", type: "" })}
            className="text-xs font-bold underline cursor-pointer"
          >
            ปิด
          </button>
        </div>
      )}

      {/* 4 Status Filter Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[
          {
            id: "all",
            label: "คำขอทั้งหมด",
            count: counts.all,
            icon: ClipboardList,
            activeCls: "border-slate-800 bg-slate-900 text-white",
            idleCls: "border-slate-200 bg-white text-slate-800 hover:border-slate-300",
            iconCls: "bg-slate-100 text-slate-700",
          },
          {
            id: "pending",
            label: "รอการอนุมัติ",
            count: counts.pending,
            icon: Clock,
            activeCls: "border-amber-500 bg-amber-50 text-amber-900 ring-2 ring-amber-500/20",
            idleCls: "border-slate-200 bg-white text-slate-800 hover:border-amber-300",
            iconCls: "bg-amber-100 text-amber-700",
          },
          {
            id: "approved",
            label: "อนุมัติแล้ว",
            count: counts.approved,
            icon: CheckCircle2,
            activeCls: "border-emerald-500 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-500/20",
            idleCls: "border-slate-200 bg-white text-slate-800 hover:border-emerald-300",
            iconCls: "bg-emerald-100 text-emerald-700",
          },
          {
            id: "rejected",
            label: "ไม่อนุมัติ",
            count: counts.rejected,
            icon: XCircle,
            activeCls: "border-rose-500 bg-rose-50 text-rose-900 ring-2 ring-rose-500/20",
            idleCls: "border-slate-200 bg-white text-slate-800 hover:border-rose-300",
            iconCls: "bg-rose-100 text-rose-700",
          },
        ].map((card) => {
          const Icon = card.icon;
          const isActive = statusFilter === card.id;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => setStatusFilter(card.id)}
              className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer flex items-center justify-between gap-2 shadow-2xs ${
                isActive ? card.activeCls : card.idleCls
              }`}
            >
              <div>
                <p
                  className={`text-xs font-bold ${
                    isActive && card.id === "all" ? "text-slate-300" : "text-slate-500"
                  }`}
                >
                  {card.label}
                </p>
                <p className="text-2xl font-black mt-0.5">{card.count}</p>
              </div>
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  isActive && card.id === "all" ? "bg-white/15 text-white" : card.iconCls
                }`}
              >
                <Icon className="w-5 h-5" />
              </div>
            </button>
          );
        })}
      </div>

      {/* Search Bar */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-2xs">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ค้นหาเลขที่คำขอ (ENG-LV-...), ชื่อบุคลากร, ประเภทการลา หรือเหตุผล..."
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-800/20 focus:border-red-800"
          />
        </div>
      </div>

      {/* Request Status Timeline Cards */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="w-10 h-10 border-4 border-red-800 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : filteredRequests.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200/80 p-12 text-center">
          <ClipboardList className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-700">ไม่พบรายการคำขอลา</h3>
          <p className="text-xs text-slate-500 mt-1">
            ลองเปลี่ยนตัวกรองสถานะหรือคำค้นหาใหม่อีกครั้ง
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredRequests.map((req) => {
            const displayName = req.full_name || user?.full_name || "บุคลากร";
            const displayDept = req.department_name || user?.department_name || "คณะวิศวกรรมศาสตร์ฯ";
            const displayAvatar = req.profile_image || (scope === "me" ? user?.profile_image : null);
            const reqCode = `ENG-LV-${String(req.id).padStart(5, "0")}`;

            const isPending = req.status === "pending";
            const isApproved = req.status === "approved";
            const isRejected = req.status === "rejected";

            return (
              <div
                key={req.id}
                className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs hover:shadow-md transition-all space-y-4"
              >
                {/* Top Row: Applicant & Actions */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5">
                    <UserAvatar src={displayAvatar} name={displayName} size="lg" />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-mono font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                          {reqCode}
                        </span>
                        <h3 className="font-extrabold text-slate-900 text-sm sm:text-base">
                          {displayName}
                        </h3>
                        <LeaveStatusBadge status={req.status} />
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">{displayDept}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPrintReq(req)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold transition cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5 text-red-700" />
                      <span>แบบฟอร์มใบลา</span>
                    </button>

                    {canManageStatus && (
                      <button
                        type="button"
                        onClick={() => openUpdateModal(req)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-red-800 hover:bg-red-900 text-white rounded-xl text-xs font-bold shadow-xs transition cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>อัปเดตสถานะ</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Leave Details Summary Pill Bar */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs bg-slate-50/90 px-4 py-2.5 rounded-xl border border-slate-100">
                  <span className="font-extrabold text-red-800 bg-red-50 border border-red-100 px-2.5 py-0.5 rounded-lg">
                    {req.leave_type_name} ({Number(req.days_count)} วัน)
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-slate-700 font-semibold">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    {formatThaiDate(req.start_date, true)} – {formatThaiDate(req.end_date, true)}
                  </span>
                  {req.reason && (
                    <span className="text-slate-600 truncate max-w-md">
                      เหตุผล: <strong className="font-semibold text-slate-800">{req.reason}</strong>
                    </span>
                  )}
                </div>

                {/* 3-Step Visual Status Stepper */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  {/* Step 1: Submitted */}
                  <div className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50/60 border border-emerald-200/70">
                    <div className="w-7 h-7 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                      <Send className="w-3.5 h-3.5" />
                    </div>
                    <div className="text-xs min-w-0">
                      <p className="font-bold text-emerald-900">1. ยื่นคำขอลาแล้ว</p>
                      <p className="text-[11px] text-emerald-700 mt-0.5">
                        {formatThaiDateTime(req.created_at)}
                      </p>
                    </div>
                  </div>

                  {/* Step 2: Review */}
                  <div
                    className={`flex items-start gap-2.5 p-3 rounded-xl border ${
                      isPending
                        ? "bg-amber-50/80 border-amber-300"
                        : "bg-emerald-50/60 border-emerald-200/70"
                    }`}
                  >
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                        isPending ? "bg-amber-500 text-white" : "bg-emerald-600 text-white"
                      }`}
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                    </div>
                    <div className="text-xs min-w-0">
                      <p
                        className={`font-bold ${
                          isPending ? "text-amber-900" : "text-emerald-900"
                        }`}
                      >
                        2. {isPending ? "รอผู้บังคับบัญชาพิจารณา" : "ผ่านการตรวจสอบแล้ว"}
                      </p>
                      <p
                        className={`text-[11px] mt-0.5 ${
                          isPending ? "text-amber-700" : "text-emerald-700"
                        }`}
                      >
                        {isPending
                          ? "กำลังดำเนินการพิจารณาคำขอ"
                          : `ผู้พิจารณา: ${req.approver_name || "ผู้มีอำนาจอนุมัติ"}`}
                      </p>
                    </div>
                  </div>

                  {/* Step 3: Final Result */}
                  <div
                    className={`flex items-start gap-2.5 p-3 rounded-xl border ${
                      isApproved
                        ? "bg-emerald-50/80 border-emerald-300"
                        : isRejected
                        ? "bg-rose-50/80 border-rose-300"
                        : "bg-slate-50 border-slate-200"
                    }`}
                  >
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                        isApproved
                          ? "bg-emerald-600 text-white"
                          : isRejected
                          ? "bg-rose-600 text-white"
                          : "bg-slate-300 text-white"
                      }`}
                    >
                      {isApproved ? (
                        <FileCheck2 className="w-3.5 h-3.5" />
                      ) : isRejected ? (
                        <XCircle className="w-3.5 h-3.5" />
                      ) : (
                        <Clock className="w-3.5 h-3.5" />
                      )}
                    </div>
                    <div className="text-xs min-w-0">
                      <p
                        className={`font-bold ${
                          isApproved
                            ? "text-emerald-900"
                            : isRejected
                            ? "text-rose-900"
                            : "text-slate-600"
                        }`}
                      >
                        3.{" "}
                        {isApproved
                          ? "อนุมัติคำขอลาเรียบร้อย"
                          : isRejected
                          ? "ไม่อนุมัติคำขอลา"
                          : "รอผลการพิจารณา"}
                      </p>
                      <p
                        className={`text-[11px] mt-0.5 ${
                          isApproved
                            ? "text-emerald-700"
                            : isRejected
                            ? "text-rose-700"
                            : "text-slate-500"
                        }`}
                      >
                        {req.approved_at
                          ? formatThaiDateTime(req.approved_at)
                          : "ยังไม่มีผลการพิจารณา"}
                      </p>
                      {req.reject_reason && (
                        <p className="text-[11px] text-rose-700 font-semibold mt-0.5">
                          หมายเหตุ: {req.reject_reason}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Update Status Modal */}
      <Modal
        isOpen={!!editingReq}
        onClose={() => setEditingReq(null)}
        title="อัปเดตสถานะคำขอลางาน"
        maxWidth="max-w-md"
      >
        {editingReq && (
          <form onSubmit={handleSaveStatus} className="space-y-4">
            <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80 text-xs space-y-1">
              <p className="font-extrabold text-slate-900 text-sm">
                {editingReq.full_name || user?.full_name}
              </p>
              <p className="text-slate-600">
                {editingReq.leave_type_name} ({Number(editingReq.days_count)} วัน) •{" "}
                {formatThaiDate(editingReq.start_date, true)} – {formatThaiDate(editingReq.end_date, true)}
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-2">
                เลือกสถานะใหม่ <span className="text-red-500">*</span>
              </label>
              <div className="grid grid-cols-1 gap-2">
                {[
                  {
                    value: "pending",
                    label: "รอการอนุมัติ (Pending)",
                    desc: "อยู่ระหว่างตรวจสอบ / ยังไม่ได้อนุมัติ",
                    active: "border-amber-500 bg-amber-50 text-amber-900",
                    dot: "bg-amber-500",
                  },
                  {
                    value: "approved",
                    label: "อนุมัติแล้ว (Approved)",
                    desc: "อนุญาตให้ลาและหักวันลาอัตโนมัติ",
                    active: "border-emerald-500 bg-emerald-50 text-emerald-900",
                    dot: "bg-emerald-500",
                  },
                  {
                    value: "rejected",
                    label: "ไม่อนุมัติ (Rejected)",
                    desc: "ปฏิเสธคำขอและคืนวันลาอัตโนมัติ",
                    active: "border-rose-500 bg-rose-50 text-rose-900",
                    dot: "bg-rose-500",
                  },
                ].map((opt) => (
                  <label
                    key={opt.value}
                    className={`flex items-center gap-3 p-3 rounded-xl border-2 cursor-pointer transition ${
                      newStatus === opt.value
                        ? opt.active
                        : "border-slate-200 hover:border-slate-300 bg-white"
                    }`}
                  >
                    <input
                      type="radio"
                      name="status"
                      value={opt.value}
                      checked={newStatus === opt.value}
                      onChange={(e) => setNewStatus(e.target.value)}
                      className="text-red-800 focus:ring-red-800"
                    />
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${opt.dot}`} />
                    <div>
                      <p className="text-xs sm:text-sm font-bold">{opt.label}</p>
                      <p className="text-[11px] opacity-80">{opt.desc}</p>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                หมายเหตุ / เหตุผลเพิ่มเติม (ถ้ามี)
              </label>
              <textarea
                rows={3}
                value={statusNote}
                onChange={(e) => setStatusNote(e.target.value)}
                placeholder="เช่น อนุมัติตามเสนอ, กรุณาแนบใบรับรองแพทย์เพิ่มเติม..."
                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-800/20 focus:border-red-800"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setEditingReq(null)}
                className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl text-xs font-bold hover:bg-slate-100 cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 bg-red-800 hover:bg-red-900 text-white rounded-xl text-xs font-bold shadow-sm transition cursor-pointer disabled:opacity-50"
              >
                {saving ? "กำลังบันทึก..." : "บันทึกการอัปเดตสถานะ"}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Official Leave Form Print Modal */}
      <OfficialLeaveFormModal
        isOpen={!!printReq}
        onClose={() => setPrintReq(null)}
        request={printReq}
        user={user}
      />
    </div>
  );
}
