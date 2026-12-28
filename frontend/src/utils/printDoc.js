import { formatThaiDate, formatThaiDateTime } from "./dateUtils";

/**
 * ฟังก์ชันสร้างและสั่งพิมพ์เอกสารทางการ A4 ในหน้าต่างแยก (100% Clean Print & PDF ไม่ติดพื้นหลัง ไม่ขาว)
 */
export function printOfficialDocument(htmlBody, title = "เอกสารทางการ_มหาวิทยาลัยกาฬสินธุ์") {
  const printWindow = window.open("", "_blank", "width=900,height=1100");
  if (!printWindow) {
    alert("กรุณาอนุญาตให้เบราว์เซอร์เปิด Pop-up เพื่อพิมพ์เอกสารทางการ");
    return;
  }

  printWindow.document.write(`
    <!DOCTYPE html>
    <html lang="th">
    <head>
      <meta charset="UTF-8">
      <title>${title}</title>
      <link rel="preconnect" href="https://fonts.googleapis.com">
      <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
      <link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;700;800&display=swap" rel="stylesheet">
      <style>
        @page {
          size: A4 portrait;
          margin: 12mm 15mm 12mm 15mm;
        }
        * {
          box-sizing: border-box;
          margin: 0;
          padding: 0;
        }
        body {
          font-family: 'Sarabun', 'TH Sarabun New', 'Segoe UI', Tahoma, sans-serif;
          font-size: 13.5pt;
          line-height: 1.55;
          color: #000000;
          background: #ffffff;
          padding: 10px 20px;
        }
        .header {
          text-align: center;
          border-bottom: 2px solid #000000;
          padding-bottom: 10px;
          margin-bottom: 14px;
        }
        .header h1 {
          font-size: 18pt;
          font-weight: 800;
          margin-bottom: 3px;
        }
        .header h2 {
          font-size: 13pt;
          font-weight: 600;
        }
        .badge {
          display: inline-block;
          margin-top: 8px;
          padding: 2px 14px;
          border: 1px solid #000000;
          border-radius: 4px;
          font-weight: bold;
          font-size: 12.5pt;
        }
        .meta-row {
          display: flex;
          justify-content: space-between;
          margin-bottom: 12px;
          font-size: 12.5pt;
        }
        .subject-row {
          margin-bottom: 12px;
          font-size: 13pt;
        }
        .content-para {
          text-align: justify;
          text-indent: 2.5em;
          margin-bottom: 10px;
          line-height: 1.6;
        }
        .table-balance {
          width: 100%;
          border-collapse: collapse;
          margin: 14px 0;
          font-size: 12pt;
        }
        .table-balance th, .table-balance td {
          border: 1px solid #000000;
          padding: 5px 8px;
          text-align: center;
        }
        .table-balance th {
          background-color: #f4f4f4;
          font-weight: bold;
        }
        .signature-row {
          margin-top: 18px;
          display: flex;
          justify-content: flex-end;
          text-align: center;
        }
        .signature-box {
          width: 250px;
          font-size: 12.5pt;
        }
        .approval-grid {
          display: flex;
          gap: 12px;
          margin-top: 16px;
          padding-top: 12px;
          border-top: 1.5px solid #000000;
        }
        .approval-col {
          flex: 1;
          border: 1px solid #000000;
          padding: 10px;
          border-radius: 4px;
          font-size: 11.5pt;
          text-align: center;
        }
        .approval-col p {
          margin-bottom: 4px;
        }
        .footer-stamp {
          margin-top: 18px;
          text-align: center;
          font-size: 9pt;
          color: #555555;
          border-top: 1px solid #cccccc;
          padding-top: 4px;
        }
        /* ===== Official KSU Leave Form (A4 Single Page Exact Layout) ===== */
        .ksu-form {
          font-family: 'Sarabun', 'TH Sarabun New', sans-serif;
          font-size: 11.5pt;
          line-height: 1.55;
          color: #000000;
        }
        .ksu-title {
          text-align: center;
          font-size: 14.5pt;
          font-weight: 700;
          margin-bottom: 6px;
        }
        .ksu-top-right {
          display: flex;
          justify-content: flex-end;
          margin-bottom: 4px;
        }
        .ksu-top-right-inner {
          width: 245px;
          text-align: left;
        }
        .ksu-row {
          display: flex;
          align-items: baseline;
          flex-wrap: wrap;
          margin-bottom: 3px;
        }
        .ksu-indent {
          padding-left: 52px;
        }
        .ksu-dot {
          display: inline-block;
          border-bottom: 1px dotted #000000;
          padding: 0 4px;
          text-align: center;
          min-height: 16px;
          line-height: 1.25;
        }
        .ksu-dot-left {
          text-align: left;
        }
        .ksu-flex {
          flex: 1;
        }
        .ksu-checkbox {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 12px;
          height: 12px;
          border: 1px solid #000000;
          font-size: 10pt;
          font-weight: 700;
          line-height: 1;
          margin-right: 4px;
          vertical-align: middle;
        }
        .ksu-num {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 15px;
          height: 15px;
          border-radius: 50%;
          background: #000000;
          color: #ffffff;
          font-size: 9pt;
          font-weight: 700;
          margin-right: 4px;
          vertical-align: middle;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        .ksu-type-grid {
          display: flex;
          align-items: flex-start;
          margin: 3px 0;
        }
        .ksu-type-label {
          width: 78px;
          padding-left: 26px;
          padding-top: 22px;
          flex-shrink: 0;
        }
        .ksu-type-options {
          flex: 1;
        }
        .ksu-two-col {
          display: flex;
          gap: 22px;
          margin-top: 10px;
          align-items: flex-start;
        }
        .ksu-col-left {
          width: 48%;
        }
        .ksu-col-right {
          width: 52%;
        }
        .ksu-stat-table {
          width: 100%;
          border-collapse: collapse;
          margin-bottom: 12px;
          font-size: 10.5pt;
        }
        .ksu-stat-table th, .ksu-stat-table td {
          border: 1px solid #000000;
          padding: 3px 4px;
          text-align: center;
          vertical-align: top;
        }
        .ksu-stat-table th {
          font-weight: 700;
        }
        .ksu-sub-unit {
          font-size: 9pt;
          display: block;
        }
        .ksu-block {
          margin-bottom: 10px;
        }
        .ksu-underline {
          text-decoration: underline;
          font-weight: 700;
        }
        .ksu-center {
          text-align: center;
        }
        @media print {
          body {
            padding: 0;
          }
        }
      </style>
    </head>
    <body>
      ${htmlBody}
      <script>
        setTimeout(function() {
          window.print();
        }, 300);
      </script>
    </body>
    </html>
  `);
  printWindow.document.close();
}

const THAI_MONTHS_FULL = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"
];

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getThaiDateParts(dateInput) {
  if (!dateInput) return null;
  const str = String(dateInput).split("T")[0];
  const parts = str.split("-").map(Number);
  if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
    return { day: parts[2], month: THAI_MONTHS_FULL[parts[1] - 1] || "", year: parts[0] + 543 };
  }
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return null;
  return { day: d.getDate(), month: THAI_MONTHS_FULL[d.getMonth()] || "", year: d.getFullYear() + 543 };
}

/**
 * สร้าง HTML แบบใบลาป่วย / ลาคลอดบุตร / ลากิจส่วนตัว ฉบับทางการของมหาวิทยาลัยกาฬสินธุ์ (A4 1 หน้าเป๊ะ)
 */
export function generateKsuOfficialLeaveHTML({ request = null, user = null, blankMode = false } = {}) {
  const reqUser = request?.user || user || {};
  const showUserData = !blankMode;

  const fullName = showUserData ? escapeHtml(reqUser.full_name || request?.full_name || "") : "";
  const position = showUserData ? escapeHtml(reqUser.position || request?.position || "") : "";
  const department = showUserData ? escapeHtml(reqUser.department_name || request?.department_name || "") : "";
  const phone = showUserData ? (reqUser.phone || request?.phone || "") : "";
  const email = showUserData ? (reqUser.email || request?.email || "") : "";
  const contactText = escapeHtml([phone ? `โทร. ${phone}` : "", email ? `อีเมล ${email}` : ""].filter(Boolean).join("  "));

  const roleMap = {
    admin: "บุคลากรสายสนับสนุน / ผู้ดูแลระบบ",
    staff: "พนักงานมหาวิทยาลัยสายสนับสนุน",
    head: "พนักงานมหาวิทยาลัยสายวิชาการ",
    lecturer: "พนักงานมหาวิทยาลัยสายวิชาการ",
  };
  const staffType = showUserData ? escapeHtml(roleMap[reqUser.role] || "") : "";

  const dateParts = showUserData ? getThaiDateParts(request?.created_at || new Date()) : null;
  const approvedParts = request?.approved_at ? getThaiDateParts(request.approved_at) : null;

  const leaveTypeName = request?.leave_type_name || "";
  const isSick = leaveTypeName.includes("ป่วย");
  const isPersonal = leaveTypeName.includes("กิจ");
  const isMaternity = leaveTypeName.includes("คลอด");

  const subjectText = request?.leave_type_name ? escapeHtml(`ขออนุญาต${request.leave_type_name}`) : "";
  const reasonText = escapeHtml(request?.reason || "");
  const startDateText = request?.start_date ? escapeHtml(formatThaiDate(request.start_date)) : "";
  const endDateText = request?.end_date ? escapeHtml(formatThaiDate(request.end_date)) : "";
  const daysText = request?.days_count ? `${Number(request.days_count)}` : "";

  const isApproved = request?.status === "approved";
  const isRejected = request?.status === "rejected";

  const stepsList = !blankMode && Array.isArray(request?.approval_steps) ? request.approval_steps : [];
  const getStepInfo = (docNum) => {
    const s = stepsList.find((item) => String(item.doc_number) === String(docNum));
    if (!s || (s.status !== "approved" && s.status !== "rejected")) return null;
    return {
      name: escapeHtml(s.acted_by_name || s.assigned_user_name || ""),
      position: escapeHtml(s.acted_by_position || s.assigned_user_position || ""),
      comment: escapeHtml(s.comment || (s.status === "approved" ? "เห็นควรอนุญาต" : "ไม่เห็นควรอนุญาต")),
      parts: s.acted_at ? getThaiDateParts(s.acted_at) : null,
    };
  };
  const step4 = getStepInfo("4");
  const step5 = getStepInfo("5");
  const step6 = getStepInfo("6");
  const step2 = getStepInfo("2");
  const step3 = getStepInfo("3");
  const step7 = getStepInfo("7");

  const approverName = step7?.name || (isApproved || isRejected ? escapeHtml(request?.approver_name || "") : "");
  const step7Parts = step7?.parts || approvedParts;
  const approvedDateLine = step7Parts
    ? `วันที่ ${step7Parts.day} เดือน ${step7Parts.month} พ.ศ. ${step7Parts.year}`
    : "";

  const dot = (val, style = "") =>
    `<span class="ksu-dot" style="${style}">${val ? `<strong>${val}</strong>` : "&nbsp;"}</span>`;
  const cb = (checked) => `<span class="ksu-checkbox">${checked ? "✓" : ""}</span>`;
  const num = (n) => `<span class="ksu-num">${n}</span>`;

  return `
    <div class="ksu-form">
      <div class="ksu-title">แบบใบลาป่วย / ลาคลอดบุตร / ลากิจส่วนตัว</div>

      <div class="ksu-top-right">
        <div class="ksu-top-right-inner">
          <div>มหาวิทยาลัยกาฬสินธุ์</div>
          <div>
            วันที่${dot(dateParts?.day, "min-width: 42px;")}เดือน${dot(dateParts?.month, "min-width: 82px;")}พ.ศ.${dot(dateParts?.year, "min-width: 46px;")}
          </div>
        </div>
      </div>

      <div class="ksu-row">
        <strong style="margin-right: 12px;">เรื่อง</strong>
        ${dot(subjectText, "min-width: 240px; text-align: left;")}
      </div>
      <div class="ksu-row" style="margin-bottom: 6px;">
        <strong style="margin-right: 12px;">เรียน</strong>
        <span>อธิการบดีมหาวิทยาลัยกาฬสินธุ์</span>
      </div>

      <div class="ksu-row ksu-indent">
        <span>ข้าพเจ้า</span>
        ${dot(fullName, "flex: 1; min-width: 170px;")}
        <span>เป็นบุคลากรประเภท</span>
        ${dot(staffType, "flex: 1; min-width: 155px;")}
      </div>

      <div class="ksu-row">
        <span>ตำแหน่ง</span>
        ${dot(position, "min-width: 170px;")}
        <span>สังกัด</span>
        ${dot(department, "flex: 1; min-width: 220px;")}
      </div>

      <div class="ksu-type-grid">
        <div class="ksu-type-label">ขอลา</div>
        <div class="ksu-type-options">
          <div style="margin-bottom: 2px;">${cb(isSick)} ป่วย</div>
          <div class="ksu-row" style="margin-bottom: 2px;">
            <span style="margin-right: 10px;">${cb(isPersonal)} กิจส่วนตัว</span>
            <span>เนื่องจาก</span>
            ${dot(reasonText, "flex: 1; min-width: 180px; text-align: left;")}
          </div>
          <div>${cb(isMaternity)} คลอดบุตร</div>
        </div>
      </div>

      <div class="ksu-row" style="margin-top: 3px;">
        <span>ตั้งแต่วันที่</span>
        ${dot(startDateText, "flex: 1; min-width: 125px;")}
        <span>ถึงวันที่</span>
        ${dot(endDateText, "flex: 1; min-width: 125px;")}
        <span>มีกำหนด</span>
        ${dot(daysText, "min-width: 62px;")}
        <span>วัน</span>
      </div>

      <div class="ksu-row">
        <span style="margin-right: 8px;">ข้าพเจ้าได้ลา</span>
        <span style="margin-right: 12px;">${cb(false)} ป่วย</span>
        <span style="margin-right: 12px;">${cb(false)} กิจส่วนตัว</span>
        <span style="margin-right: 12px;">${cb(false)} คลอดบุตร</span>
        <span>ครั้งสุดท้ายตั้งแต่วันที่</span>
        ${dot("", "flex: 1; min-width: 110px;")}
      </div>

      <div class="ksu-row">
        <span>ถึงวันที่</span>
        ${dot("", "flex: 1; min-width: 130px;")}
        <span>มีกำหนด</span>
        ${dot("", "min-width: 60px;")}
        <span style="margin: 0 6px;">วัน</span>
        <span>ในระหว่างลา จะติดต่อข้าพเจ้าได้ที่</span>
      </div>

      <div class="ksu-row">
        ${dot(contactText, "width: 100%; text-align: left;")}
      </div>

      <div class="ksu-two-col">
        <!-- LEFT COLUMN -->
        <div class="ksu-col-left">
          <table class="ksu-stat-table">
            <thead>
              <tr>
                <th style="width: 24%;">ประเภทลา</th>
                <th style="width: 25%;">ลามาแล้ว</th>
                <th style="width: 25%;">ลาครั้งนี้</th>
                <th style="width: 26%;">รวมเป็น</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style="vertical-align: middle; padding: 6px 4px;">ป่วย</td>
                <td><span class="ksu-sub-unit">(วันทำการ)</span><div style="height: 18px;"></div></td>
                <td><span class="ksu-sub-unit">(วันทำการ)</span><div style="height: 18px; font-weight: 700;">${isSick ? daysText : ""}</div></td>
                <td><span class="ksu-sub-unit">(วันทำการ)</span><div style="height: 18px; font-weight: 700;">${isSick ? daysText : ""}</div></td>
              </tr>
              <tr>
                <td style="vertical-align: middle; padding: 6px 4px;">กิจส่วนตัว</td>
                <td><span class="ksu-sub-unit">(วันทำการ)</span><div style="height: 18px;"></div></td>
                <td><span class="ksu-sub-unit">(วันทำการ)</span><div style="height: 18px; font-weight: 700;">${isPersonal ? daysText : ""}</div></td>
                <td><span class="ksu-sub-unit">(วันทำการ)</span><div style="height: 18px; font-weight: 700;">${isPersonal ? daysText : ""}</div></td>
              </tr>
              <tr>
                <td style="padding: 5px 4px;">คลอดบุตร</td>
                <td></td>
                <td style="font-weight: 700;">${isMaternity ? daysText : ""}</td>
                <td style="font-weight: 700;">${isMaternity ? daysText : ""}</td>
              </tr>
            </tbody>
          </table>

          <!-- 4 -->
          <div class="ksu-block">
            <div class="ksu-row">
              ${num(4)}<span>ลงชื่อ</span>${dot(step4?.name || "", "flex: 1;")}<span>ผู้ตรวจสอบ</span>
            </div>
            <div class="ksu-center">(${dot(step4?.name || "", "min-width: 145px;")})</div>
            <div class="ksu-center">${dot(step4?.position || "", "min-width: 150px;")}</div>
            <div class="ksu-center">
              วันที่${dot(step4?.parts?.day || "", "min-width: 34px;")}เดือน${dot(step4?.parts?.month || "", "min-width: 68px;")}พ.ศ.${dot(step4?.parts?.year || "", "min-width: 42px;")}
            </div>
          </div>

          <!-- 5 -->
          <div class="ksu-block" style="margin-top: 14px;">
            <div class="ksu-row">
              ${num(5)}<span>ลงชื่อ</span>${dot(step5?.name || "", "flex: 1;")}<span>ผู้บังคับบัญชาผู้ตรวจสอบ</span>
            </div>
            <div class="ksu-center">(${dot(step5?.name || "", "min-width: 145px;")})</div>
            <div class="ksu-center">${dot(step5?.position || "", "min-width: 150px;")}</div>
            <div class="ksu-center">
              วันที่${dot(step5?.parts?.day || "", "min-width: 34px;")}เดือน${dot(step5?.parts?.month || "", "min-width: 68px;")}พ.ศ.${dot(step5?.parts?.year || "", "min-width: 42px;")}
            </div>
          </div>

          <!-- 6 -->
          <div class="ksu-block" style="margin-top: 14px;">
            <div class="ksu-row">
              ${num(6)}<span>ลงชื่อ</span>${dot(step6?.name || "", "flex: 1;")}<span>ผู้บังคับบัญชาผู้ตรวจสอบ</span>
            </div>
            <div style="text-align: right; padding-right: 34px;">เหนือขึ้นไป</div>
            <div class="ksu-center">(${dot(step6?.name || "", "min-width: 145px;")})</div>
            <div class="ksu-center">${dot(step6?.position || "", "min-width: 150px;")}</div>
            <div class="ksu-center">
              วันที่${dot(step6?.parts?.day || "", "min-width: 34px;")}เดือน${dot(step6?.parts?.month || "", "min-width: 68px;")}พ.ศ.${dot(step6?.parts?.year || "", "min-width: 42px;")}
            </div>
          </div>
        </div>

        <!-- RIGHT COLUMN -->
        <div class="ksu-col-right">
          <div class="ksu-block ksu-center">
            <div style="font-weight: 700;">ขอแสดงความนับถือ</div>
            <div style="margin-top: 10px;">(ลงชื่อ)${dot("", "min-width: 160px;")}</div>
            <div>(${dot(fullName, "min-width: 170px;")})</div>
            <div class="ksu-row" style="padding-left: 16px;">
              <span>ตำแหน่ง</span>${dot(position, "flex: 1;")}
            </div>
          </div>

          <!-- 2 -->
          <div class="ksu-block">
            <div style="margin-bottom: 2px;">${num(2)}<span class="ksu-underline">ความเห็นผู้บังคับบัญชาชั้นต้น</span></div>
            <div>${dot(step2?.comment || "", "width: 100%;")}</div>
            <div class="ksu-row" style="margin-top: 6px;"><span>ลงชื่อ</span>${dot(step2?.name || "", "flex: 1;")}</div>
            <div class="ksu-center">(${dot(step2?.name || "", "min-width: 170px;")})</div>
            <div class="ksu-row"><span>ตำแหน่ง</span>${dot(step2?.position || "", "flex: 1;")}</div>
            <div>วันที่${dot(step2?.parts?.day || "", "min-width: 38px;")}เดือน${dot(step2?.parts?.month || "", "min-width: 78px;")}พ.ศ.${dot(step2?.parts?.year || "", "min-width: 46px;")}</div>
          </div>

          <!-- 3 -->
          <div class="ksu-block">
            <div style="margin-bottom: 2px;">${num(3)}<span class="ksu-underline">ความเห็นผู้บังคับบัญชาเหนือขึ้นไป</span></div>
            <div>${dot(step3?.comment || "", "width: 100%;")}</div>
            <div class="ksu-row" style="margin-top: 6px;"><span>ลงชื่อ</span>${dot(step3?.name || "", "flex: 1;")}</div>
            <div class="ksu-center">(${dot(step3?.name || "", "min-width: 170px;")})</div>
            <div class="ksu-row"><span>ตำแหน่ง</span>${dot(step3?.position || "", "flex: 1;")}</div>
            <div>วันที่${dot(step3?.parts?.day || "", "min-width: 38px;")}เดือน${dot(step3?.parts?.month || "", "min-width: 78px;")}พ.ศ.${dot(step3?.parts?.year || "", "min-width: 46px;")}</div>
          </div>

          <!-- 7 -->
          <div class="ksu-block">
            <div style="margin-bottom: 4px;">${num(7)}<span class="ksu-underline">คำสั่ง</span></div>
            <div class="ksu-center" style="margin: 4px 0 8px 0;">
              <span style="margin-right: 36px;">${cb(isApproved)} อนุญาต</span>
              <span>${cb(isRejected)} ไม่อนุญาต</span>
            </div>
            <div class="ksu-row"><span>ลงชื่อ</span>${dot(step7?.name || "", "flex: 1;")}</div>
            <div class="ksu-center">(${dot(approverName, "min-width: 170px;")})</div>
            <div class="ksu-center">${dot(approvedDateLine, "min-width: 185px;")}</div>
          </div>
        </div>
      </div>
    </div>
  `;
}

/**
 * สร้าง HTML สำหรับใบลาของบุคลากร (Leave Request Form)
 */
export function generateLeaveRequestHTML(request, user) {
  const leaveType = request?.leave_type_name || "";
  // ใช้แบบฟอร์มทางการมหาวิทยาลัยกาฬสินธุ์สำหรับ ลาป่วย / ลากิจส่วนตัว / ลาคลอดบุตร
  if (!leaveType.includes("พักผ่อน") && !leaveType.includes("พักร้อน")) {
    return generateKsuOfficialLeaveHTML({ request, user, blankMode: false });
  }

  const reqUser = request.user || user || {};
  const isApproved = request.status === "approved";

  return `
    <div class="header">
      <h1>มหาวิทยาลัยกาฬสินธุ์</h1>
      <h2>คณะวิศวกรรมศาสตร์และเทคโนโลยีอุตสาหกรรม</h2>
      <div class="badge">แบบใบลา (${request.leave_type_name || "การลา"})</div>
    </div>

    <div class="meta-row">
      <div>
        <p><strong>เลขที่คำขอ:</strong> ENG-LV-${String(request.id).padStart(5, "0")}</p>
        <p><strong>เขียนที่:</strong> คณะวิศวกรรมศาสตร์และเทคโนโลยีอุตสาหกรรม</p>
      </div>
      <div style="text-align: right;">
        <p><strong>วันที่ยื่นคำขอ:</strong> ${formatThaiDate(request.created_at || new Date())}</p>
      </div>
    </div>

    <div class="subject-row">
      <p><strong>เรื่อง:</strong> ขออนุญาต${request.leave_type_name}</p>
      <p style="margin-top: 3px;"><strong>เรียน:</strong> คณบดีคณะวิศวกรรมศาสตร์และเทคโนโลยีอุตสาหกรรม (ผ่านหัวหน้าสาขาวิชา)</p>
    </div>

    <div class="content-para">
      ข้าพเจ้า <strong>${reqUser.full_name || request.full_name || "บุคลากร"}</strong> 
      รหัสประจำตัว <strong>${reqUser.employee_code || request.employee_code || "-"}</strong> 
      ตำแหน่ง <strong>${reqUser.position || request.position || "อาจารย์/บุคลากร"}</strong> 
      สังกัด <strong>${reqUser.department_name || request.department_name || "คณะวิศวกรรมศาสตร์และเทคโนโลยีอุตสาหกรรม"}</strong> 
      มีความประสงค์ขอ <strong>${request.leave_type_name}</strong> เนื่องจาก <strong>${request.reason || "มีภารกิจจำเป็น"}</strong>
    </div>

    <div class="content-para">
      โดยขอลาตั้งแต่วันที่ <strong>${formatThaiDate(request.start_date)}</strong> ถึงวันที่ 
      <strong>${formatThaiDate(request.end_date)}</strong> มีกำหนด <strong>${request.days_count} วันทำการ</strong>
    </div>

    <div class="content-para">
      ในระหว่างการลานี้ ข้าพเจ้าสามารถติดต่อได้ที่เบอร์โทรศัพท์ <strong>${reqUser.phone || request.phone || "-"}</strong> หรืออีเมล 
      <strong>${reqUser.email || request.email || "-"}</strong>
    </div>

    <div class="signature-row">
      <div class="signature-box">
        <p style="border-bottom: 1px dotted #000; padding-bottom: 4px; font-weight: bold;">
          ( ${reqUser.full_name || request.full_name || "...................................................."} )
        </p>
        <p style="margin-top: 3px; font-size: 11pt;">ผู้ขอลา (ลงนามอิเล็กทรอนิกส์)</p>
        <p style="font-size: 10pt; color: #444;">วันที่ ${formatThaiDate(request.created_at || new Date())}</p>
      </div>
    </div>

    <div class="approval-grid">
      <div class="approval-col">
        <p style="font-weight: bold; margin-bottom: 8px;">๑. ความเห็นของหัวหน้าสาขาวิชา</p>
        <p style="text-align: left; margin-bottom: 4px;">[✓] เห็นควรอนุญาต</p>
        <p style="font-size: 10pt; color: #444; font-style: italic; margin-bottom: 16px;">"ตรวจสอบตารางงานแล้ว ไม่กระทบการเรียนการสอน"</p>
        <p style="font-weight: bold;">${request.approver_name || "รศ.ดร.วิศวกิจ นวัตกรรม"}</p>
        <p style="font-size: 10pt; color: #555;">หัวหน้าสาขาวิชา</p>
      </div>

      <div class="approval-col">
        <p style="font-weight: bold; margin-bottom: 8px;">๒. คำสั่งคณบดี / ผู้มีอำนาจ</p>
        <p style="text-align: left; margin-bottom: 4px; font-weight: bold;">[${isApproved ? "✓" : " "}] อนุมัติ &nbsp;&nbsp;&nbsp; [${!isApproved ? "✓" : " "}] ไม่อนุมัติ</p>
        <p style="font-size: 10pt; color: #444; margin-bottom: 16px;">
          ${request.approved_at ? "อนุมัติเมื่อ: " + formatThaiDateTime(request.approved_at) : "รอการอนุมัติ"}
        </p>
        <p style="font-weight: bold;">${request.approver_name || "คณบดีคณะวิศวกรรมศาสตร์และเทคโนโลยีอุตสาหกรรม"}</p>
        <p style="font-size: 10pt; color: #555;">คณบดีคณะวิศวกรรมศาสตร์และเทคโนโลยีอุตสาหกรรม</p>
      </div>
    </div>

    <div class="footer-stamp">
      เอกสารนี้สร้างขึ้นโดยระบบสารสนเทศบุคลากรและการลางานออนไลน์ มหาวิทยาลัยกาฬสินธุ์ (Electronic Form Verified)
    </div>
  `;
}

/**
 * สร้าง HTML สำหรับแบบฟอร์มเปล่าทางการ / เอกสารคณะ (Templates)
 */
export function generateTemplateHTML(doc, user, options = {}) {
  const title = doc.title || "";
  const category = doc.category || "";
  const fileUrl = doc.file_url || "";

  if (
    fileUrl === "template://ksu-sick-personal-leave" ||
    title.includes("ลาป่วย") ||
    title.includes("ลาคลอดบุตร") ||
    title.includes("ลากิจส่วนตัว")
  ) {
    return generateKsuOfficialLeaveHTML({
      user,
      blankMode: !!options.blankMode,
    });
  }

  if (title.includes("เดินทาง") || title.includes("ประชุม")) {
    return `
      <div class="header">
        <h1>บันทึกข้อความ</h1>
        <h2>คณะวิศวกรรมศาสตร์และเทคโนโลยีอุตสาหกรรม มหาวิทยาลัยกาฬสินธุ์</h2>
        <div class="badge">แบบขออนุมัติเดินทางไปปฏิบัติงานและประชุมวิชาการ</div>
      </div>

      <div class="meta-row">
        <div>
          <p><strong>หน่วยงาน:</strong> ${user?.department_name || "สำนักงานคณบดีคณะวิศวกรรมศาสตร์"}</p>
          <p><strong>เรื่อง:</strong> ขออนุมัติเดินทางไปปฏิบัติงาน ประชุมวิชาการ และนำเสนอผลงานวิจัย</p>
        </div>
        <div style="text-align: right;">
          <p><strong>วันที่:</strong> ${formatThaiDate(new Date())}</p>
          <p><strong>เรียน:</strong> คณบดีคณะวิศวกรรมศาสตร์ฯ</p>
        </div>
      </div>

      <div class="content-para">
        ด้วยข้าพเจ้า <strong>${user?.full_name || "...................................................."}</strong> 
        ตำแหน่ง <strong>${user?.position || "อาจารย์ประจำสาขาวิชา"}</strong> 
        สังกัด <strong>${user?.department_name || "คณะวิศวกรรมศาสตร์และเทคโนโลยีอุตสาหกรรม"}</strong> 
        มีความประสงค์จะเดินทางไปปฏิบัติงาน/ประชุมวิชาการ ณ ............................................................................ 
        ระหว่างวันที่ ............................................. ถึงวันที่ ............................................. รวมระยะเวลา ................... วัน
      </div>

      <div class="content-para">
        ในการนี้ ข้าพเจ้าได้ดำเนินการจัดตารางสอนชดเชยและมอบหมายงานในหน้าที่ให้อาจารย์ ................................................................ 
        ปฏิบัติหน้าที่แทนเรียบร้อยแล้ว โดยไม่กระทบต่อการจัดการเรียนการสอนและภารกิจของทางราชการ
      </div>

      <div class="signature-row">
        <div class="signature-box">
          <p style="border-bottom: 1px dotted #000; padding-bottom: 4px; font-weight: bold;">
            ( ${user?.full_name || "...................................................."} )
          </p>
          <p style="margin-top: 3px; font-size: 11pt;">ผู้ขออนุมัติ</p>
          <p style="font-size: 10pt; color: #444;">วันที่ ${formatThaiDate(new Date())}</p>
        </div>
      </div>

      <div class="approval-grid">
        <div class="approval-col">
          <p style="font-weight: bold; margin-bottom: 8px;">ความเห็นของหัวหน้าสาขาวิชา</p>
          <p style="margin: 20px 0 4px 0;">( ................................................................ )</p>
          <p style="font-size: 10pt; color: #555;">หัวหน้าสาขาวิชา</p>
        </div>
        <div class="approval-col">
          <p style="font-weight: bold; margin-bottom: 8px;">คำสั่งคณบดีคณะวิศวกรรมศาสตร์ฯ</p>
          <p style="margin: 20px 0 4px 0;">( ................................................................ )</p>
          <p style="font-size: 10pt; color: #555;">คณบดีคณะวิศวกรรมศาสตร์ฯ</p>
        </div>
      </div>

      <div class="footer-stamp">
        เอกสารอิเล็กทรอนิกส์ คณะวิศวกรรมศาสตร์และเทคโนโลยีอุตสาหกรรม มหาวิทยาลัยกาฬสินธุ์
      </div>
    `;
  }

  if (title.includes("ลา") || title.includes("พักผ่อน") || title.includes("ป่วย")) {
    return `
      <div class="header">
        <h1>มหาวิทยาลัยกาฬสินธุ์</h1>
        <h2>คณะวิศวกรรมศาสตร์และเทคโนโลยีอุตสาหกรรม</h2>
        <div class="badge">แบบใบลา (ลาป่วย • ลากิจส่วนตัว • ลาพักผ่อน)</div>
      </div>

      <div class="meta-row">
        <div>
          <p><strong>เขียนที่:</strong> มหาวิทยาลัยกาฬสินธุ์</p>
        </div>
        <div style="text-align: right;">
          <p><strong>วันที่:</strong> ${formatThaiDate(new Date())}</p>
        </div>
      </div>

      <div class="subject-row">
        <p><strong>เรื่อง:</strong> ขออนุญาตลา ( [ ] ลาป่วย &nbsp;&nbsp; [ ] ลากิจส่วนตัว &nbsp;&nbsp; [ ] ลาพักผ่อน )</p>
        <p style="margin-top: 3px;"><strong>เรียน:</strong> คณบดีคณะวิศวกรรมศาสตร์และเทคโนโลยีอุตสาหกรรม (ผ่านหัวหน้าสาขาวิชา)</p>
      </div>

      <div class="content-para">
        ข้าพเจ้า <strong>${user?.full_name || "...................................................."}</strong> 
        รหัสประจำตัว <strong>${user?.employee_code || "......................."}</strong> 
        ตำแหน่ง <strong>${user?.position || "อาจารย์ประจำสาขาวิชา"}</strong> 
        สังกัด <strong>${user?.department_name || "คณะวิศวกรรมศาสตร์และเทคโนโลยีอุตสาหกรรม"}</strong>
      </div>

      <div class="content-para">
        มีความประสงค์ขอลาเนื่องจาก .................................................................................................................................... 
        ตั้งแต่วันที่ ........................................ ถึงวันที่ ........................................ มีกำหนด ........... วันทำการ
      </div>

      <div class="content-para">
        ในระหว่างการลานี้ ข้าพเจ้าสามารถติดต่อได้ที่เบอร์โทรศัพท์ <strong>${user?.phone || "...................................................."}</strong> 
        อีเมล <strong>${user?.email || "................................@ksu.ac.th"}</strong>
      </div>

      <table class="table-balance">
        <thead>
          <tr>
            <th>ประเภทการลา</th>
            <th>สิทธิ์วันลาปีนี้</th>
            <th>ลามาแล้ว (วัน)</th>
            <th>ลาครั้งนี้ (วัน)</th>
            <th>คงเหลือ (วัน)</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td style="font-weight: bold;">ลาพักผ่อนประจำปี</td>
            <td>๑๐</td>
            <td>........</td>
            <td>........</td>
            <td>........</td>
          </tr>
          <tr>
            <td style="font-weight: bold;">ลาป่วย / ลากิจ</td>
            <td>๓๐ / ๑๐</td>
            <td>........</td>
            <td>........</td>
            <td>........</td>
          </tr>
        </tbody>
      </table>

      <div class="approval-grid">
        <div class="approval-col">
          <p style="font-weight: bold; margin-bottom: 6px;">ความเห็นของหัวหน้าสาขาวิชา</p>
          <p style="font-size: 11pt; margin-bottom: 12px;">[ ] เห็นควรอนุญาต &nbsp;&nbsp; [ ] ไม่เห็นควรอนุญาต</p>
          <p style="font-weight: bold;">( ................................................................ )</p>
          <p style="font-size: 10pt; color: #555;">หัวหน้าสาขาวิชา</p>
        </div>

        <div class="approval-col">
          <p style="font-weight: bold; margin-bottom: 6px;">คำสั่งคณบดีคณะวิศวกรรมศาสตร์ฯ</p>
          <p style="font-size: 11pt; margin-bottom: 12px;">[ ] อนุมัติ &nbsp;&nbsp; [ ] ไม่อนุมัติ</p>
          <p style="font-weight: bold;">( ................................................................ )</p>
          <p style="font-size: 10pt; color: #555;">คณบดีคณะวิศวกรรมศาสตร์ฯ</p>
        </div>
      </div>

      <div class="footer-stamp">
        เอกสารอิเล็กทรอนิกส์ คณะวิศวกรรมศาสตร์และเทคโนโลยีอุตสาหกรรม มหาวิทยาลัยกาฬสินธุ์
      </div>
    `;
  }

  // เอกสารทั่วไป / ระเบียบ / คู่มือ
  return `
    <div class="header">
      <h1>${title}</h1>
      <h2>มหาวิทยาลัยกาฬสินธุ์ • คณะวิศวกรรมศาสตร์และเทคโนโลยีอุตสาหกรรม</h2>
      <div class="badge">หมวดหมู่: ${category}</div>
    </div>

    <div class="content-para" style="margin-top: 20px;">
      เอกสารนี้เป็นเอกสารและแบบฟอร์มมาตรฐานของคณะวิศวกรรมศาสตร์และเทคโนโลยีอุตสาหกรรม มหาวิทยาลัยกาฬสินธุ์ 
      สำหรับให้อาจารย์ บุคลากร และเจ้าหน้าที่ใช้ในการดำเนินงานทางราชการ
    </div>

    <div style="margin: 20px 0; padding: 15px; border: 1px solid #000; border-radius: 4px; font-size: 12.5pt;">
      <p style="font-weight: bold; margin-bottom: 8px;">สาระสำคัญและข้อปฏิบัติ:</p>
      <ul style="padding-left: 24px; line-height: 1.7;">
        <li>บุคลากรสามารถยื่นคำขอและติดตามสถานะได้ผ่านระบบสารสนเทศออนไลน์ตลอด ๒๔ ชั่วโมง</li>
        <li>การยื่นขออนุมัติลางานล่วงหน้าควรดำเนินการก่อนวันเดินทางอย่างน้อย ๓ วันทำการ</li>
        <li>เอกสารนี้ได้รับการรับรองความถูกต้องตามระเบียบมหาวิทยาลัยกาฬสินธุ์ ว่าด้วยการบริหารงานบุคคล</li>
      </ul>
    </div>

    <div class="footer-stamp" style="margin-top: 40px;">
      ฝ่ายบริหารงานบุคคลและเทคโนโลยีสารสนเทศ คณะวิศวกรรมศาสตร์และเทคโนโลยีอุตสาหกรรม มหาวิทยาลัยกาฬสินธุ์
    </div>
  `;
}
