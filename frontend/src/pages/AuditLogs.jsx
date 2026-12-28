import { useState, useEffect } from "react";
import { auditService } from "../services/auditService";
import { RoleBadge } from "../components/Badge";
import { formatThaiDateTime } from "../utils/dateUtils";
import {
  FileClock,
  RefreshCw,
  Search,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Trash2,
  FileText,
  SlidersHorizontal,
  Clock,
} from "lucide-react";

const ACTION_META = {
  APPROVE_STEP: {
    label: "ยืนยันขั้นตอนลา",
    cls: "bg-emerald-100 text-emerald-800 border-emerald-200",
    icon: CheckCircle2,
  },
  REJECT_STEP: {
    label: "ไม่อนุมัติขั้นตอนลา",
    cls: "bg-rose-100 text-rose-800 border-rose-200",
    icon: XCircle,
  },
  UPDATE_LEAVE_STATUS: {
    label: "อัปเดตสถานะคำขอ",
    cls: "bg-blue-100 text-blue-800 border-blue-200",
    icon: SlidersHorizontal,
  },
  CANCEL_LEAVE: {
    label: "ยกเลิกคำขอลา",
    cls: "bg-amber-100 text-amber-800 border-amber-200",
    icon: Trash2,
  },
  UPDATE_ROLE: {
    label: "เปลี่ยนสิทธิ์ผู้ใช้",
    cls: "bg-purple-100 text-purple-800 border-purple-200",
    icon: ShieldCheck,
  },
  UPDATE_APPROVAL_CONFIG: {
    label: "แก้ผังยืนยัน 6 ขั้นตอน",
    cls: "bg-red-100 text-red-800 border-red-200",
    icon: ShieldCheck,
  },
  UPDATE_LEAVE_BALANCE: {
    label: "ปรับยอดวันลา",
    cls: "bg-indigo-100 text-indigo-800 border-indigo-200",
    icon: SlidersHorizontal,
  },
  DELETE_USER: {
    label: "ลบบุคลากร",
    cls: "bg-rose-100 text-rose-800 border-rose-200",
    icon: Trash2,
  },
  UPLOAD_DOCUMENT: {
    label: "อัปโหลดเอกสาร",
    cls: "bg-teal-100 text-teal-800 border-teal-200",
    icon: FileText,
  },
  DELETE_DOCUMENT: {
    label: "ลบเอกสาร",
    cls: "bg-rose-100 text-rose-800 border-rose-200",
    icon: Trash2,
  },
  CREATE_ANNOUNCEMENT: {
    label: "สร้างประกาศ",
    cls: "bg-sky-100 text-sky-800 border-sky-200",
    icon: FileText,
  },
  DELETE_ANNOUNCEMENT: {
    label: "ลบประกาศ",
    cls: "bg-rose-100 text-rose-800 border-rose-200",
    icon: Trash2,
  },
};

const FILTER_TABS = [
  { id: "all", label: "ทั้งหมด" },
  { id: "LEAVE_ACTIONS", label: "ยืนยัน / สถานะ / ยกเลิกการลา" },
  { id: "ROLE_ACTIONS", label: "สิทธิ์ผู้จัดการ & ผัง 6 ขั้นตอน" },
  { id: "UPDATE_LEAVE_BALANCE", label: "ปรับยอดวันลา" },
  { id: "DOC_ACTIONS", label: "เอกสาร & ประกาศ" },
];

export default function AuditLogs() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionFilter, setActionFilter] = useState("all");
  const [search, setSearch] = useState("");

  const loadLogs = async () => {
    setLoading(true);
    try {
      const data = await auditService.getAuditLogs({
        action: actionFilter !== "all" ? actionFilter : undefined,
        search: search.trim() || undefined,
      });
      setLogs(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Failed to load audit logs:", err);
      setLogs([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
  }, [actionFilter]);

  const handleSearch = (e) => {
    e.preventDefault();
    loadLogs();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5 flex-wrap">
            <span className="p-2 bg-red-800 text-white rounded-xl shadow-xs">
              <FileClock className="w-5 h-5" />
            </span>
            <span>ประวัติการทำงานระบบ (Audit Log)</span>
            <span className="text-[11px] bg-red-100 text-red-800 border border-red-200 px-2.5 py-0.5 rounded-full font-bold">
              เฉพาะ Admin & เจ้าหน้าที่
            </span>
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            ตรวจสอบบันทึกย้อนหลังการเปลี่ยนสิทธิ์ การแก้ไขผังผู้ยืนยัน การปรับวันลา และการอนุมัติคำขอทั้งหมด
          </p>
        </div>

        <button
          type="button"
          onClick={loadLogs}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold shadow-2xs transition self-start sm:self-auto cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>รีเฟรชประวัติ</span>
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {FILTER_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActionFilter(tab.id)}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition shrink-0 cursor-pointer ${
              actionFilter === tab.id
                ? "bg-red-800 text-white shadow-xs"
                : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Search Bar */}
      <form
        onSubmit={handleSearch}
        className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-2xs flex gap-2"
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ค้นหาชื่อผู้ดำเนินการ หรือรายละเอียดกิจกรรม..."
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-800/20 focus:border-red-800"
          />
        </div>
        <button
          type="submit"
          className="px-4 py-2 bg-slate-900 hover:bg-black text-white text-xs sm:text-sm font-bold rounded-xl cursor-pointer"
        >
          ค้นหา
        </button>
      </form>

      {/* Logs Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <div className="py-16 flex justify-center">
            <div className="w-9 h-9 border-4 border-red-800 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : logs.length === 0 ? (
          <div className="py-16 text-center text-slate-500">
            <FileClock className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-bold text-slate-700">ยังไม่มีบันทึกประวัติการทำงานในหมวดหมู่นี้</p>
            <p className="text-xs text-slate-500 mt-1">
              เมื่อมีการเปลี่ยนสิทธิ์ ยืนยันคำขอลา ยกเลิกคำขอ หรือปรับวันลา ระบบจะบันทึกอัตโนมัติที่นี่
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-[11px] uppercase tracking-wider text-slate-600">
                  <th className="py-3.5 px-4 whitespace-nowrap">วัน-เวลา</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">ผู้ดำเนินการ</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">กิจกรรม</th>
                  <th className="py-3.5 px-4">รายละเอียด</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => {
                  const meta = ACTION_META[log.action] || {
                    label: log.action,
                    cls: "bg-slate-100 text-slate-700 border-slate-200",
                    icon: Clock,
                  };
                  const Icon = meta.icon;
                  return (
                    <tr key={log.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3.5 px-4 whitespace-nowrap text-xs text-slate-600 font-medium">
                        {formatThaiDateTime(log.created_at)}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <span className="font-bold text-slate-900">
                            {log.actor_name || "ระบบ"}
                          </span>
                          {log.actor_role && <RoleBadge role={log.actor_role} />}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${meta.cls}`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          <span>{meta.label}</span>
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-700 leading-relaxed">
                        {log.details || "-"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
