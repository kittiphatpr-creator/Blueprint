import React from "react";
import { formatThaiDate } from "../utils/dateUtils";

const THAI_MONTHS_FULL = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"
];

export function parseThaiDateParts(dateInput) {
  if (!dateInput) return null;
  const str = String(dateInput).split("T")[0];
  const parts = str.split("-").map(Number);
  if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
    return {
      day: parts[2],
      month: THAI_MONTHS_FULL[parts[1] - 1] || "",
      year: parts[0] + 543,
    };
  }
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return null;
  return {
    day: d.getDate(),
    month: THAI_MONTHS_FULL[d.getMonth()] || "",
    year: d.getFullYear() + 543,
  };
}

function DottedFill({ value, minWidth = "min-w-[80px]", className = "" }) {
  return (
    <span
      className={`inline-block border-b border-dotted border-black text-center px-1.5 leading-tight ${minWidth} ${className}`}
    >
      {value ? <span className="font-semibold text-black">{value}</span> : "\u00A0"}
    </span>
  );
}

function CheckBox({ checked }) {
  return (
    <span className="inline-flex items-center justify-center w-3.5 h-3.5 border border-black text-[11px] leading-none font-bold align-middle mr-1 bg-white">
      {checked ? "✓" : ""}
    </span>
  );
}

function CircledNum({ n }) {
  return (
    <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-black text-white text-[10px] font-bold mr-1 align-middle shrink-0">
      {n}
    </span>
  );
}

/**
 * แบบใบลาป่วย / ลาคลอดบุตร / ลากิจส่วนตัว — มหาวิทยาลัยกาฬสินธุ์ (รูปแบบทางการตามไฟล์ PDF)
 * รองรับทั้งโหมด "ใบลาจริงที่มีข้อมูล" (request) และโหมด "แบบฟอร์มเปล่า / กรอกข้อมูลผู้ใช้เบื้องต้น" (blankMode)
 */
export default function KsuLeaveFormPreview({ request = null, user = null, blankMode = false }) {
  const reqUser = request?.user || user || {};
  const showUserData = !blankMode;

  const fullName = showUserData ? (reqUser.full_name || request?.full_name || "") : "";
  const position = showUserData ? (reqUser.position || request?.position || "") : "";
  const department = showUserData ? (reqUser.department_name || request?.department_name || "") : "";
  const phone = showUserData ? (reqUser.phone || request?.phone || "") : "";
  const email = showUserData ? (reqUser.email || request?.email || "") : "";
  const contactText = [phone ? `โทร. ${phone}` : "", email ? `อีเมล ${email}` : ""].filter(Boolean).join("  ");

  const dateParts = showUserData ? parseThaiDateParts(request?.created_at || new Date()) : null;
  const approvedParts = request?.approved_at ? parseThaiDateParts(request.approved_at) : null;

  const leaveTypeName = request?.leave_type_name || "";
  const isSick = leaveTypeName.includes("ป่วย");
  const isPersonal = leaveTypeName.includes("กิจ");
  const isMaternity = leaveTypeName.includes("คลอด");

  const subjectText = request?.leave_type_name ? `ขออนุญาต${request.leave_type_name}` : "";
  const reasonText = request?.reason || "";
  const startDateText = request?.start_date ? formatThaiDate(request.start_date) : "";
  const endDateText = request?.end_date ? formatThaiDate(request.end_date) : "";
  const daysText = request?.days_count ? `${Number(request.days_count)}` : "";

  const isApproved = request?.status === "approved";
  const isRejected = request?.status === "rejected";

  const stepsList = !blankMode && Array.isArray(request?.approval_steps) ? request.approval_steps : [];
  const getStepInfo = (docNum) => {
    const s = stepsList.find((item) => String(item.doc_number) === String(docNum));
    if (!s || (s.status !== "approved" && s.status !== "rejected")) return null;
    return {
      name: s.acted_by_name || s.assigned_user_name || "",
      position: s.acted_by_position || s.assigned_user_position || "",
      comment: s.comment || (s.status === "approved" ? "เห็นควรอนุญาต" : "ไม่เห็นควรอนุญาต"),
      status: s.status,
      parts: s.acted_at ? parseThaiDateParts(s.acted_at) : null,
    };
  };
  const step4 = getStepInfo("4");
  const step5 = getStepInfo("5");
  const step6 = getStepInfo("6");
  const step2 = getStepInfo("2");
  const step3 = getStepInfo("3");
  const step7 = getStepInfo("7");
  const step7Name = step7?.name || (isApproved || isRejected ? request?.approver_name || "" : "");
  const step7Parts = step7?.parts || approvedParts;

  const roleMap = {
    admin: "บุคลากรสายสนับสนุน / ผู้ดูแลระบบ",
    staff: "พนักงานมหาวิทยาลัยสายสนับสนุน",
    head: "พนักงานมหาวิทยาลัยสายวิชาการ",
    lecturer: "พนักงานมหาวิทยาลัยสายวิชาการ",
  };
  const staffType = showUserData ? (roleMap[reqUser.role] || "") : "";

  return (
    <div
      className="bg-white text-black border border-slate-300 shadow-sm mx-auto px-7 sm:px-11 py-7 sm:py-9 text-[12px] sm:text-[13px] leading-[1.65]"
      style={{ fontFamily: "'Sarabun', 'TH Sarabun New', sans-serif", maxWidth: "794px" }}
    >
      {/* Form Title */}
      <h1 className="text-center text-[15px] sm:text-[17px] font-bold tracking-tight mb-2">
        แบบใบลาป่วย / ลาคลอดบุตร / ลากิจส่วนตัว
      </h1>

      {/* Top Right University & Date */}
      <div className="flex flex-col items-end mb-2">
        <div className="w-64 sm:w-72 text-left">
          <p className="font-medium">มหาวิทยาลัยกาฬสินธุ์</p>
          <p className="mt-0.5">
            วันที่<DottedFill value={dateParts?.day} minWidth="min-w-[44px]" />
            เดือน<DottedFill value={dateParts?.month} minWidth="min-w-[82px]" />
            พ.ศ.<DottedFill value={dateParts?.year} minWidth="min-w-[48px]" />
          </p>
        </div>
      </div>

      {/* Subject & Salutation */}
      <div className="space-y-1 mb-2">
        <p className="flex items-baseline gap-2">
          <span className="font-bold shrink-0">เรื่อง</span>
          <DottedFill value={subjectText} minWidth="min-w-[200px]" className="text-left" />
        </p>
        <p className="flex items-baseline gap-2">
          <span className="font-bold shrink-0">เรียน</span>
          <span>อธิการบดีมหาวิทยาลัยกาฬสินธุ์</span>
        </p>
      </div>

      {/* Applicant Details */}
      <div className="space-y-1.5 mb-2">
        <p className="pl-12 sm:pl-16 flex flex-wrap items-baseline gap-y-1">
          <span>ข้าพเจ้า</span>
          <DottedFill value={fullName} minWidth="min-w-[175px] flex-1" />
          <span>เป็นบุคลากรประเภท</span>
          <DottedFill value={staffType} minWidth="min-w-[155px] flex-1" />
        </p>
        <p className="flex flex-wrap items-baseline gap-y-1">
          <span>ตำแหน่ง</span>
          <DottedFill value={position} minWidth="min-w-[165px]" />
          <span>สังกัด</span>
          <DottedFill value={department} minWidth="min-w-[240px] flex-1" />
        </p>

        {/* Leave Type Checkboxes */}
        <div className="grid grid-cols-[70px_1fr] sm:grid-cols-[88px_1fr] items-start pt-0.5">
          <div className="pt-6 pl-4 sm:pl-8">ขอลา</div>
          <div className="space-y-1">
            <div>
              <CheckBox checked={isSick} />
              <span>ป่วย</span>
            </div>
            <div className="flex flex-wrap items-baseline gap-y-1">
              <CheckBox checked={isPersonal} />
              <span className="mr-2">กิจส่วนตัว</span>
              <span>เนื่องจาก</span>
              <DottedFill value={reasonText} minWidth="min-w-[200px] flex-1" className="text-left" />
            </div>
            <div>
              <CheckBox checked={isMaternity} />
              <span>คลอดบุตร</span>
            </div>
          </div>
        </div>

        {/* Date Range */}
        <p className="flex flex-wrap items-baseline gap-y-1 pt-0.5">
          <span>ตั้งแต่วันที่</span>
          <DottedFill value={startDateText} minWidth="min-w-[135px] flex-1" />
          <span>ถึงวันที่</span>
          <DottedFill value={endDateText} minWidth="min-w-[135px] flex-1" />
          <span>มีกำหนด</span>
          <DottedFill value={daysText} minWidth="min-w-[65px]" />
          <span>วัน</span>
        </p>

        {/* Previous Leave & Contact */}
        <p className="flex flex-wrap items-baseline gap-y-1">
          <span className="mr-2">ข้าพเจ้าได้ลา</span>
          <span className="mr-3"><CheckBox checked={false} />ป่วย</span>
          <span className="mr-3"><CheckBox checked={false} />กิจส่วนตัว</span>
          <span className="mr-3"><CheckBox checked={false} />คลอดบุตร</span>
          <span>ครั้งสุดท้ายตั้งแต่วันที่</span>
          <DottedFill value="" minWidth="min-w-[110px] flex-1" />
        </p>
        <p className="flex flex-wrap items-baseline gap-y-1">
          <span>ถึงวันที่</span>
          <DottedFill value="" minWidth="min-w-[125px] flex-1" />
          <span>มีกำหนด</span>
          <DottedFill value="" minWidth="min-w-[60px]" />
          <span className="mx-1">วัน</span>
          <span>ในระหว่างลา จะติดต่อข้าพเจ้าได้ที่</span>
        </p>
        <p>
          <DottedFill value={contactText} minWidth="w-full" className="text-left" />
        </p>
      </div>

      {/* Lower 2-Column Official Section */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 mt-4 items-start">
        {/* LEFT COLUMN: Leave Stats Table + Verifiers 4, 5, 6 */}
        <div className="space-y-4">
          {/* Stats Table */}
          <table className="w-full border-collapse border border-black text-center text-[11px] sm:text-[12px]">
            <thead>
              <tr>
                <th className="border border-black py-1 px-1 font-bold">ประเภทลา</th>
                <th className="border border-black py-1 px-1 font-bold">ลามาแล้ว</th>
                <th className="border border-black py-1 px-1 font-bold">ลาครั้งนี้</th>
                <th className="border border-black py-1 px-1 font-bold">รวมเป็น</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="border border-black py-2 px-1">ป่วย</td>
                <td className="border border-black py-1 px-1 align-top">
                  <div className="text-[10px]">(วันทำการ)</div>
                  <div className="min-h-[16px]"></div>
                </td>
                <td className="border border-black py-1 px-1 align-top">
                  <div className="text-[10px]">(วันทำการ)</div>
                  <div className="min-h-[16px] font-bold">{isSick ? daysText : ""}</div>
                </td>
                <td className="border border-black py-1 px-1 align-top">
                  <div className="text-[10px]">(วันทำการ)</div>
                  <div className="min-h-[16px] font-bold">{isSick ? daysText : ""}</div>
                </td>
              </tr>
              <tr>
                <td className="border border-black py-2 px-1">กิจส่วนตัว</td>
                <td className="border border-black py-1 px-1 align-top">
                  <div className="text-[10px]">(วันทำการ)</div>
                  <div className="min-h-[16px]"></div>
                </td>
                <td className="border border-black py-1 px-1 align-top">
                  <div className="text-[10px]">(วันทำการ)</div>
                  <div className="min-h-[16px] font-bold">{isPersonal ? daysText : ""}</div>
                </td>
                <td className="border border-black py-1 px-1 align-top">
                  <div className="text-[10px]">(วันทำการ)</div>
                  <div className="min-h-[16px] font-bold">{isPersonal ? daysText : ""}</div>
                </td>
              </tr>
              <tr>
                <td className="border border-black py-1.5 px-1">คลอดบุตร</td>
                <td className="border border-black py-1.5 px-1"></td>
                <td className="border border-black py-1.5 px-1 font-bold">{isMaternity ? daysText : ""}</td>
                <td className="border border-black py-1.5 px-1 font-bold">{isMaternity ? daysText : ""}</td>
              </tr>
            </tbody>
          </table>

          {/* Box 4: ผู้ตรวจสอบ */}
          <div className="space-y-1 pt-1">
            <p className="flex items-baseline">
              <CircledNum n="4" />
              <span>ลงชื่อ</span>
              <DottedFill value={step4 ? step4.name : ""} minWidth="flex-1" />
              <span>ผู้ตรวจสอบ</span>
            </p>
            <p className="text-center">
              (<DottedFill value={step4?.name || ""} minWidth="min-w-[140px]" />)
            </p>
            <p className="text-center">
              <DottedFill value={step4?.position || ""} minWidth="min-w-[145px]" />
            </p>
            <p className="text-center">
              วันที่<DottedFill value={step4?.parts?.day || ""} minWidth="min-w-[34px]" />
              เดือน<DottedFill value={step4?.parts?.month || ""} minWidth="min-w-[70px]" />
              พ.ศ.<DottedFill value={step4?.parts?.year || ""} minWidth="min-w-[42px]" />
            </p>
          </div>

          {/* Box 5: ผู้บังคับบัญชาผู้ตรวจสอบ */}
          <div className="space-y-1 pt-2">
            <p className="flex items-baseline">
              <CircledNum n="5" />
              <span>ลงชื่อ</span>
              <DottedFill value={step5 ? step5.name : ""} minWidth="flex-1" />
              <span>ผู้บังคับบัญชาผู้ตรวจสอบ</span>
            </p>
            <p className="text-center">
              (<DottedFill value={step5?.name || ""} minWidth="min-w-[140px]" />)
            </p>
            <p className="text-center">
              <DottedFill value={step5?.position || ""} minWidth="min-w-[145px]" />
            </p>
            <p className="text-center">
              วันที่<DottedFill value={step5?.parts?.day || ""} minWidth="min-w-[34px]" />
              เดือน<DottedFill value={step5?.parts?.month || ""} minWidth="min-w-[70px]" />
              พ.ศ.<DottedFill value={step5?.parts?.year || ""} minWidth="min-w-[42px]" />
            </p>
          </div>

          {/* Box 6: ผู้บังคับบัญชาผู้ตรวจสอบ เหนือขึ้นไป */}
          <div className="space-y-1 pt-2">
            <p className="flex items-baseline">
              <CircledNum n="6" />
              <span>ลงชื่อ</span>
              <DottedFill value={step6 ? step6.name : ""} minWidth="flex-1" />
              <span>ผู้บังคับบัญชาผู้ตรวจสอบ</span>
            </p>
            <p className="text-right pr-8">เหนือขึ้นไป</p>
            <p className="text-center">
              (<DottedFill value={step6?.name || ""} minWidth="min-w-[140px]" />)
            </p>
            <p className="text-center">
              <DottedFill value={step6?.position || ""} minWidth="min-w-[145px]" />
            </p>
            <p className="text-center">
              วันที่<DottedFill value={step6?.parts?.day || ""} minWidth="min-w-[34px]" />
              เดือน<DottedFill value={step6?.parts?.month || ""} minWidth="min-w-[70px]" />
              พ.ศ.<DottedFill value={step6?.parts?.year || ""} minWidth="min-w-[42px]" />
            </p>
          </div>
        </div>

        {/* RIGHT COLUMN: Applicant Sign + Opinions 2, 3 + Order 7 */}
        <div className="space-y-3.5">
          {/* Applicant Signature */}
          <div className="space-y-1 text-center">
            <p className="font-bold">ขอแสดงความนับถือ</p>
            <p className="pt-2">
              (ลงชื่อ)<DottedFill value={fullName ? "" : ""} minWidth="min-w-[155px]" />
            </p>
            <p>
              (<DottedFill value={fullName} minWidth="min-w-[165px]" />)
            </p>
            <p className="text-left pl-4">
              ตำแหน่ง<DottedFill value={position} minWidth="min-w-[185px]" />
            </p>
          </div>

          {/* Box 2: ความเห็นผู้บังคับบัญชาชั้นต้น */}
          <div className="space-y-1 pt-1">
            <p className="flex items-center font-bold">
              <CircledNum n="2" />
              <span className="underline underline-offset-2">ความเห็นผู้บังคับบัญชาชั้นต้น</span>
            </p>
            <p><DottedFill value={step2?.comment || ""} minWidth="w-full" /></p>
            <p className="flex items-baseline">
              <span>ลงชื่อ</span>
              <DottedFill value={step2 ? step2.name : ""} minWidth="flex-1" />
            </p>
            <p className="text-center">
              (<DottedFill value={step2?.name || ""} minWidth="min-w-[170px]" />)
            </p>
            <p className="flex items-baseline">
              <span>ตำแหน่ง</span>
              <DottedFill value={step2?.position || ""} minWidth="flex-1" />
            </p>
            <p>
              วันที่<DottedFill value={step2?.parts?.day || ""} minWidth="min-w-[38px]" />
              เดือน<DottedFill value={step2?.parts?.month || ""} minWidth="min-w-[76px]" />
              พ.ศ.<DottedFill value={step2?.parts?.year || ""} minWidth="min-w-[46px]" />
            </p>
          </div>

          {/* Box 3: ความเห็นผู้บังคับบัญชาเหนือขึ้นไป */}
          <div className="space-y-1 pt-1">
            <p className="flex items-center font-bold">
              <CircledNum n="3" />
              <span className="underline underline-offset-2">ความเห็นผู้บังคับบัญชาเหนือขึ้นไป</span>
            </p>
            <p><DottedFill value={step3?.comment || ""} minWidth="w-full" /></p>
            <p className="flex items-baseline">
              <span>ลงชื่อ</span>
              <DottedFill value={step3 ? step3.name : ""} minWidth="flex-1" />
            </p>
            <p className="text-center">
              (<DottedFill value={step3?.name || ""} minWidth="min-w-[170px]" />)
            </p>
            <p className="flex items-baseline">
              <span>ตำแหน่ง</span>
              <DottedFill value={step3?.position || ""} minWidth="flex-1" />
            </p>
            <p>
              วันที่<DottedFill value={step3?.parts?.day || ""} minWidth="min-w-[38px]" />
              เดือน<DottedFill value={step3?.parts?.month || ""} minWidth="min-w-[76px]" />
              พ.ศ.<DottedFill value={step3?.parts?.year || ""} minWidth="min-w-[46px]" />
            </p>
          </div>

          {/* Box 7: คำสั่ง */}
          <div className="space-y-1.5 pt-1">
            <p className="flex items-center font-bold">
              <CircledNum n="7" />
              <span className="underline underline-offset-2">คำสั่ง</span>
            </p>
            <div className="flex items-center justify-center gap-10 py-1">
              <span><CheckBox checked={isApproved} />อนุญาต</span>
              <span><CheckBox checked={isRejected} />ไม่อนุญาต</span>
            </div>
            <p className="flex items-baseline pt-2">
              <span>ลงชื่อ</span>
              <DottedFill value={step7 ? step7.name : ""} minWidth="flex-1" />
            </p>
            <p className="text-center">
              (<DottedFill value={step7Name} minWidth="min-w-[170px]" />)
            </p>
            <p className="text-center">
              <DottedFill
                value={
                  step7Parts
                    ? `วันที่ ${step7Parts.day} เดือน ${step7Parts.month} พ.ศ. ${step7Parts.year}`
                    : ""
                }
                minWidth="min-w-[190px]"
              />
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
