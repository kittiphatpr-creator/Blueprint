import { useState, useEffect, useMemo } from "react";
import { employeeService } from "../services/employeeService";
import { leaveService } from "../services/leaveService";
import { useAuth } from "../context/AuthContext";
import { ROLES, ROLE_LABELS } from "../utils/permissions";
import { RoleBadge } from "../components/Badge";
import UserAvatar from "../components/UserAvatar";
import {
  ShieldCheck,
  Search,
  CheckCircle,
  AlertCircle,
  Save,
  Users,
  Crown,
  UserCog,
  Briefcase,
  GraduationCap,
  Check,
  X,
  RefreshCw,
  ListChecks,
  Lock,
} from "lucide-react";

const CIRCLED_NUMS = {
  "2": "❷",
  "3": "❸",
  "4": "❹",
  "5": "❺",
  "6": "❻",
  "7": "❼",
};

const ROLE_OPTIONS = [
  { value: ROLES.ADMIN, label: "ผู้ดูแลระบบ (Admin)" },
  { value: ROLES.STAFF, label: "เจ้าหน้าที่คณะ (Staff)" },
  { value: ROLES.HEAD, label: "หัวหน้าสาขาวิชา (Head)" },
  { value: ROLES.LECTURER, label: "อาจารย์ / บุคลากร (Lecturer)" },
];

const PERMISSION_MATRIX = [
  { feature: "ดู Dashboard ภาพรวม & ยื่นคำขอลางาน", admin: true, staff: true, head: true, lecturer: true },
  { feature: "ดูประวัติการลาของตนเอง & ปฏิทินคณะ", admin: true, staff: true, head: true, lecturer: true },
  { feature: "ดูข้อมูลบุคลากรคณะ & ปรับเพิ่มวันลา", admin: true, staff: true, head: true, lecturer: false },
  { feature: "อัปเดตสถานะคำขอ & ส่งออกรายงานรวม Excel", admin: true, staff: true, head: true, lecturer: false },
  { feature: "กดยืนยัน / พิจารณาอนุมัติคำขอลาตามขั้นตอนที่ได้รับมอบหมาย", admin: true, staff: true, head: true, lecturer: false },
  { feature: "จัดการสิทธิ์ผู้จัดการ & กำหนดผังผู้ยืนยัน 6 ขั้นตอน", admin: true, staff: true, head: false, lecturer: false },
  { feature: "ลบข้อมูลบุคลากร / สิทธิ์ผู้ดูแลสูงสุด", admin: true, staff: false, head: false, lecturer: false },
];

export default function RoleManagement() {
  const { user } = useAuth();
  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [approvalSteps, setApprovalSteps] = useState([]);
  const [savingSteps, setSavingSteps] = useState(false);
  const [stepsDirty, setStepsDirty] = useState(false);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [deptFilter, setDeptFilter] = useState("");

  // Track pending edits per employee id: { [empId]: { role, department_id } }
  const [drafts, setDrafts] = useState({});
  const [savingId, setSavingId] = useState(null);
  const [message, setMessage] = useState({ text: "", type: "" });

  const loadData = async () => {
    setLoading(true);
    try {
      const [empData, deptData, stepsData] = await Promise.all([
        employeeService.getEmployees(),
        employeeService.getDepartments(),
        leaveService.getApprovalConfig().catch(() => []),
      ]);
      setEmployees(Array.isArray(empData) ? empData : []);
      setDepartments(Array.isArray(deptData) ? deptData : []);
      setApprovalSteps(Array.isArray(stepsData) ? stepsData : []);
      setStepsDirty(false);
      setDrafts({});
    } catch (err) {
      console.error("Failed to load employees for role management:", err);
      setMessage({ text: "ไม่สามารถโหลดรายชื่อบุคลากรได้", type: "error" });
    } finally {
      setLoading(false);
    }
  };

  const handleStepChange = (stepOrder, field, value) => {
    setApprovalSteps((prev) =>
      prev.map((s) => (s.step_order === stepOrder ? { ...s, [field]: value } : s))
    );
    setStepsDirty(true);
  };

  const handleSaveApprovalSteps = async () => {
    const activeCount = approvalSteps.filter((s) => s.is_active).length;
    if (activeCount === 0) {
      setMessage({ text: "ต้องเปิดใช้งานอย่างน้อย 1 ขั้นตอนในการยืนยัน", type: "error" });
      return;
    }
    setSavingSteps(true);
    setMessage({ text: "", type: "" });
    try {
      const payload = approvalSteps.map((s) => ({
        step_order: s.step_order,
        title: s.title,
        approver_user_id: s.approver_user_id ? parseInt(s.approver_user_id, 10) : null,
        is_active: Boolean(s.is_active),
      }));
      const res = await leaveService.updateApprovalConfig(payload);
      if (Array.isArray(res?.steps)) {
        setApprovalSteps(res.steps);
      }
      setStepsDirty(false);
      setMessage({
        text: `บันทึกผังผู้ยืนยันคำขอลาเรียบร้อยแล้ว (เปิดใช้งาน ${activeCount} ขั้นตอน — ต้องกดยืนยันครบทุกคนจึงจะอนุมัติ)`,
        type: "success",
      });
    } catch (err) {
      setMessage({
        text: err.response?.data?.message || "ไม่สามารถบันทึกผังผู้ยืนยันได้",
        type: "error",
      });
    } finally {
      setSavingSteps(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const roleCounts = useMemo(() => {
    return {
      admin: employees.filter((e) => e.role === ROLES.ADMIN).length,
      staff: employees.filter((e) => e.role === ROLES.STAFF).length,
      head: employees.filter((e) => e.role === ROLES.HEAD).length,
      lecturer: employees.filter((e) => e.role === ROLES.LECTURER).length,
    };
  }, [employees]);

  const filteredEmployees = useMemo(() => {
    return employees.filter((emp) => {
      if (roleFilter !== "all" && emp.role !== roleFilter) return false;
      if (deptFilter && String(emp.department_id) !== String(deptFilter)) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        (emp.full_name || "").toLowerCase().includes(q) ||
        (emp.email || "").toLowerCase().includes(q) ||
        (emp.employee_code || "").toLowerCase().includes(q) ||
        (emp.department_name || "").toLowerCase().includes(q)
      );
    });
  }, [employees, roleFilter, deptFilter, search]);

  const getDraft = (emp) => {
    return drafts[emp.id] || { role: emp.role, department_id: emp.department_id || "" };
  };

  const isDirty = (emp) => {
    const d = drafts[emp.id];
    if (!d) return false;
    return d.role !== emp.role || String(d.department_id || "") !== String(emp.department_id || "");
  };

  const handleFieldChange = (emp, field, value) => {
    const current = getDraft(emp);
    setDrafts((prev) => ({
      ...prev,
      [emp.id]: { ...current, [field]: value },
    }));
  };

  const handleSaveRole = async (emp) => {
    const draft = getDraft(emp);
    setSavingId(emp.id);
    setMessage({ text: "", type: "" });

    try {
      await employeeService.updateEmployeeRole(emp.id, {
        role: draft.role,
        department_id: draft.department_id ? parseInt(draft.department_id, 10) : null,
      });

      const deptObj = departments.find((d) => String(d.id) === String(draft.department_id));
      setEmployees((prev) =>
        prev.map((item) =>
          item.id === emp.id
            ? {
                ...item,
                role: draft.role,
                department_id: draft.department_id ? parseInt(draft.department_id, 10) : null,
                department_name: deptObj?.name || item.department_name,
              }
            : item
        )
      );

      setDrafts((prev) => {
        const next = { ...prev };
        delete next[emp.id];
        return next;
      });

      setMessage({
        text: `อัปเดตสิทธิ์ของ "${emp.full_name}" เป็น "${ROLE_LABELS[draft.role] || draft.role}" เรียบร้อยแล้ว`,
        type: "success",
      });
    } catch (err) {
      setMessage({
        text: err.response?.data?.message || "ไม่สามารถอัปเดตสิทธิ์ได้",
        type: "error",
      });
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <span className="p-2 bg-red-800 text-white rounded-xl shadow-xs">
              <ShieldCheck className="w-5 h-5" />
            </span>
            <span>สิทธิ์ผู้จัดการ</span>
            <span className="text-[11px] bg-red-100 text-red-800 border border-red-200 px-2.5 py-0.5 rounded-full font-bold">
              เฉพาะ Admin & เจ้าหน้าที่
            </span>
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            กำหนดบทบาทและสิทธิ์การเข้าถึงระบบของบุคลากรในคณะวิศวกรรมศาสตร์และเทคโนโลยีอุตสาหกรรม
          </p>
        </div>

        <button
          type="button"
          onClick={loadData}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold shadow-2xs transition self-start sm:self-auto cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>รีเฟรชข้อมูล</span>
        </button>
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

      {/* 6-Step Mandatory Approval Chain Configuration */}
      <div className="bg-white rounded-2xl border-2 border-red-200/80 shadow-xs overflow-hidden">
        <div className="px-5 py-4 bg-gradient-to-r from-red-900 to-red-800 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2 bg-white/15 rounded-xl shrink-0 mt-0.5">
              <ListChecks className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold flex flex-wrap items-center gap-2">
                <span>ผังผู้ยืนยันคำขอลา 6 ขั้นตอน (ตามแบบฟอร์ม มกส.)</span>
                <span className="inline-flex items-center gap-1 text-[11px] bg-amber-400 text-slate-950 px-2.5 py-0.5 rounded-full font-extrabold">
                  <Lock className="w-3 h-3" />
                  ต้องกดยืนยันครบทุกคนจึงจะลาได้
                </span>
              </h2>
              <p className="text-xs text-red-100 mt-1">
                กำหนดรายชื่อผู้มีอำนาจตรวจสอบและยืนยันในแต่ละช่อง — หากยังยืนยันไม่ครบทุกขั้นตอนที่เปิดใช้งาน คำขอลาจะยังไม่ผ่านอนุมัติ (ไม่สามารถลาและไม่หักวันลา)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSaveApprovalSteps}
            disabled={savingSteps || loading}
            className={`inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-extrabold transition shrink-0 cursor-pointer shadow-sm ${
              stepsDirty
                ? "bg-amber-400 hover:bg-amber-300 text-slate-950 ring-2 ring-white/40"
                : "bg-white/15 hover:bg-white/25 text-white border border-white/25"
            } disabled:opacity-50`}
          >
            <Save className="w-4 h-4" />
            <span>{savingSteps ? "กำลังบันทึก..." : "บันทึกผังผู้ยืนยันทั้งหมด"}</span>
          </button>
        </div>

        <div className="p-4 sm:p-5">
          {loading ? (
            <div className="py-10 flex justify-center">
              <div className="w-8 h-8 border-4 border-red-800 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {approvalSteps.map((step) => {
                const isActive = Boolean(step.is_active);
                const docSymbol = CIRCLED_NUMS[String(step.doc_number)] || `#${step.step_order}`;
                return (
                  <div
                    key={step.step_order}
                    className={`p-4 rounded-2xl border-2 transition-all ${
                      isActive
                        ? "border-slate-200 bg-slate-50/70 hover:border-red-300"
                        : "border-dashed border-slate-200 bg-slate-100/60 opacity-65"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-2.5">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span
                          className={`inline-flex items-center justify-center w-8 h-8 rounded-xl text-sm font-black shrink-0 ${
                            isActive ? "bg-red-800 text-white" : "bg-slate-300 text-slate-600"
                          }`}
                        >
                          {docSymbol}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] font-bold uppercase tracking-wider bg-slate-200 text-slate-700 px-1.5 py-0.5 rounded-md">
                              ลำดับที่ {step.step_order}
                            </span>
                            <h3 className="text-xs sm:text-sm font-extrabold text-slate-900">
                              {step.title}
                            </h3>
                          </div>
                          {step.description && (
                            <p className="text-[11px] text-slate-500 mt-0.5">{step.description}</p>
                          )}
                        </div>
                      </div>

                      <label className="inline-flex items-center gap-1.5 cursor-pointer shrink-0 select-none">
                        <input
                          type="checkbox"
                          checked={isActive}
                          onChange={(e) =>
                            handleStepChange(step.step_order, "is_active", e.target.checked)
                          }
                          className="w-4 h-4 rounded text-red-800 focus:ring-red-800 cursor-pointer"
                        />
                        <span
                          className={`text-[11px] font-bold ${
                            isActive ? "text-emerald-700" : "text-slate-500"
                          }`}
                        >
                          {isActive ? "บังคับยืนยัน" : "ปิดใช้"}
                        </span>
                      </label>
                    </div>

                    <div className="mt-2">
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        ผู้มีสิทธิ์กดยืนยันในช่องนี้
                      </label>
                      <select
                        value={step.approver_user_id || ""}
                        disabled={!isActive}
                        onChange={(e) =>
                          handleStepChange(
                            step.step_order,
                            "approver_user_id",
                            e.target.value ? parseInt(e.target.value, 10) : null
                          )
                        }
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-red-800/20 focus:border-red-800 disabled:bg-slate-100 disabled:text-slate-400"
                      >
                        <option value="">-- ไม่เจาะจงรายบุคคล (Admin / Staff / Head กดแทนได้) --</option>
                        {employees.map((emp) => (
                          <option key={emp.id} value={emp.id}>
                            {emp.full_name} ({ROLE_LABELS[emp.role] || emp.role})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-4 pt-3.5 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
            <p>
              เปิดใช้งานบังคับยืนยันทั้งหมด{" "}
              <strong className="text-red-800 font-extrabold">
                {approvalSteps.filter((s) => s.is_active).length} / {approvalSteps.length} ขั้นตอน
              </strong>{" "}
              — ผู้ยื่นลาจะได้รับอนุมัติเมื่อผู้ยืนยันที่กำหนดไว้กดยืนยันครบทั้ง{" "}
              <strong className="text-slate-900">
                {approvalSteps.filter((s) => s.is_active).length} คน
              </strong>{" "}
              เท่านั้น
            </p>
            {stepsDirty && (
              <span className="text-amber-700 font-bold">
                * มีการแก้ไขที่ยังไม่บันทึก กรุณากดปุ่ม "บันทึกผังผู้ยืนยันทั้งหมด"
              </span>
            )}
          </div>
        </div>
      </div>

      {/* 4 Role Summary Filter Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[
          {
            role: ROLES.ADMIN,
            label: "ผู้ดูแลระบบ (Admin)",
            count: roleCounts.admin,
            icon: Crown,
            iconCls: "bg-red-100 text-red-800",
            activeCls: "border-red-700 bg-red-50/70 ring-2 ring-red-700/15",
          },
          {
            role: ROLES.STAFF,
            label: "เจ้าหน้าที่คณะ (Staff)",
            count: roleCounts.staff,
            icon: UserCog,
            iconCls: "bg-indigo-100 text-indigo-700",
            activeCls: "border-indigo-600 bg-indigo-50/70 ring-2 ring-indigo-600/15",
          },
          {
            role: ROLES.HEAD,
            label: "หัวหน้าสาขาวิชา (Head)",
            count: roleCounts.head,
            icon: Briefcase,
            iconCls: "bg-amber-100 text-amber-700",
            activeCls: "border-amber-500 bg-amber-50/70 ring-2 ring-amber-500/15",
          },
          {
            role: ROLES.LECTURER,
            label: "อาจารย์ / บุคลากร",
            count: roleCounts.lecturer,
            icon: GraduationCap,
            iconCls: "bg-emerald-100 text-emerald-700",
            activeCls: "border-emerald-500 bg-emerald-50/70 ring-2 ring-emerald-500/15",
          },
        ].map((card) => {
          const Icon = card.icon;
          const isActive = roleFilter === card.role;
          return (
            <button
              key={card.role}
              type="button"
              onClick={() => setRoleFilter(isActive ? "all" : card.role)}
              className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer flex items-center justify-between gap-2 shadow-2xs ${
                isActive ? card.activeCls : "border-slate-200 bg-white hover:border-slate-300"
              }`}
            >
              <div>
                <p className="text-xs font-bold text-slate-500">{card.label}</p>
                <p className="text-2xl font-black text-slate-900 mt-0.5">
                  {card.count} <span className="text-xs font-semibold text-slate-400">คน</span>
                </p>
              </div>
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${card.iconCls}`}>
                <Icon className="w-5 h-5" />
              </div>
            </button>
          );
        })}
      </div>

      {/* Search & Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ค้นหาชื่อ-สกุล, รหัสพนักงาน, อีเมล หรือสาขาวิชา..."
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-800/20 focus:border-red-800"
          />
        </div>

        <select
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-700 focus:bg-white focus:outline-none focus:border-red-800"
        >
          <option value="">ทุกสาขาวิชา</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>

        {roleFilter !== "all" && (
          <button
            type="button"
            onClick={() => setRoleFilter("all")}
            className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap"
          >
            แสดงทุกบทบาท ({employees.length})
          </button>
        )}
      </div>

      {/* User Role Management Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-red-800" />
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
              รายชื่อผู้ใช้งานและกำหนดสิทธิ์ ({filteredEmployees.length} คน)
            </h2>
          </div>
        </div>

        {loading ? (
          <div className="py-16 flex justify-center items-center">
            <div className="w-9 h-9 border-4 border-red-800 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : filteredEmployees.length === 0 ? (
          <div className="py-14 text-center text-slate-500 text-sm">
            ไม่พบบุคลากรที่ตรงกับเงื่อนไขการค้นหา
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 text-slate-600 text-[11px] uppercase tracking-wider border-b border-slate-100">
                  <th className="py-3 px-4">บุคลากร</th>
                  <th className="py-3 px-4">สาขาวิชา / สังกัด</th>
                  <th className="py-3 px-4">สิทธิ์ปัจจุบัน</th>
                  <th className="py-3 px-4">กำหนดสิทธิ์ผู้จัดการ / บทบาท</th>
                  <th className="py-3 px-4 text-center">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEmployees.map((emp) => {
                  const draft = getDraft(emp);
                  const changed = isDirty(emp);
                  const isSelf = Number(emp.id) === Number(user?.id);
                  const isSaving = savingId === emp.id;

                  return (
                    <tr key={emp.id} className="hover:bg-slate-50/60 transition">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <UserAvatar src={emp.profile_image} name={emp.full_name} size="md" />
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 flex items-center gap-1.5">
                              <span>{emp.full_name}</span>
                              {isSelf && (
                                <span className="text-[10px] bg-red-50 text-red-700 border border-red-200 px-1.5 py-0.2 rounded-md font-bold">
                                  คุณ
                                </span>
                              )}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {emp.employee_code} • {emp.email}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <select
                          value={draft.department_id}
                          onChange={(e) => handleFieldChange(emp, "department_id", e.target.value)}
                          className="w-full max-w-[230px] px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 focus:bg-white focus:outline-none focus:border-red-800"
                        >
                          <option value="">-- ไม่ระบุสาขา --</option>
                          {departments.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.name}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <RoleBadge role={emp.role} />
                      </td>

                      <td className="py-3.5 px-4">
                        <select
                          value={draft.role}
                          disabled={isSelf}
                          onChange={(e) => handleFieldChange(emp, "role", e.target.value)}
                          className={`w-full max-w-[220px] px-2.5 py-1.5 rounded-xl text-xs font-bold border focus:outline-none focus:border-red-800 ${
                            isSelf
                              ? "bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed"
                              : changed
                              ? "bg-amber-50 border-amber-400 text-amber-900"
                              : "bg-white border-slate-200 text-slate-800"
                          }`}
                        >
                          {ROLE_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        <button
                          type="button"
                          disabled={!changed || isSaving}
                          onClick={() => handleSaveRole(emp)}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                            changed
                              ? "bg-red-800 hover:bg-red-900 text-white shadow-xs"
                              : "bg-slate-100 text-slate-400 cursor-not-allowed"
                          }`}
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>{isSaving ? "กำลังบันทึก..." : "บันทึกสิทธิ์"}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Permission Summary Matrix */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 bg-slate-50/70">
          <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
            ตารางสรุปขอบเขตสิทธิ์แต่ละบทบาทในระบบ
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            แสดงสิทธิ์การเข้าถึงเมนูและฟังก์ชันการทำงานของแต่ละระดับผู้ใช้งาน
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-100 text-slate-600 text-[11px] uppercase">
                <th className="py-3 px-4 text-left">ฟังก์ชัน / เมนูในระบบ</th>
                <th className="py-3 px-3 text-center">ผู้ดูแลระบบ</th>
                <th className="py-3 px-3 text-center">เจ้าหน้าที่คณะ</th>
                <th className="py-3 px-3 text-center">หัวหน้าสาขา</th>
                <th className="py-3 px-3 text-center">อาจารย์ / บุคลากร</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {PERMISSION_MATRIX.map((row, idx) => (
                <tr key={idx} className="hover:bg-slate-50/50">
                  <td className="py-3 px-4 font-semibold text-slate-800">{row.feature}</td>
                  {[row.admin, row.staff, row.head, row.lecturer].map((allowed, cIdx) => (
                    <td key={cIdx} className="py-3 px-3 text-center">
                      {allowed ? (
                        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-emerald-100 text-emerald-700">
                          <Check className="w-3.5 h-3.5" />
                        </span>
                      ) : (
                        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-100 text-slate-400">
                          <X className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
