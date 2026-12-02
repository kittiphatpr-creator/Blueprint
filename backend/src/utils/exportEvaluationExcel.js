const ExcelJS = require("exceljs");
const { getFiscalPeriodFromDate, EVAL_LIMITS } = require("./salaryEvaluation");

const THAI_WEEKDAYS_SHORT = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"];
const THAI_MONTHS_SHORT = [
  "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.",
  "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค.",
];

function parseDateYMD(str) {
  if (!str) return null;
  const clean = String(str).split("T")[0];
  const parts = clean.split("-").map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return null;
  return { y: parts[0], m: parts[1], d: parts[2] };
}

/**
 * แปลงช่วงวันที่ลาให้ตรงรูปแบบรายงานทางการ มกส. เช่น:
 * - วันเดียว: "จ 6 ก.ค. 69"
 * - หลายวันเดือนเดียวกัน: "พฤ-ศ 16-17 เม.ย. 69"
 * - ข้ามเดือน: "อ 17 พ.ย. - อ 1 ธ.ค. 69"
 */
function formatShortThaiLeaveRange(startStr, endStr) {
  const s = parseDateYMD(startStr);
  const e = parseDateYMD(endStr || startStr);
  if (!s) return "";

  const sDate = new Date(s.y, s.m - 1, s.d);
  const eDate = e ? new Date(e.y, e.m - 1, e.d) : sDate;

  const sDow = THAI_WEEKDAYS_SHORT[sDate.getDay()];
  const eDow = THAI_WEEKDAYS_SHORT[eDate.getDay()];
  const sMon = THAI_MONTHS_SHORT[s.m - 1];
  const eMon = e ? THAI_MONTHS_SHORT[e.m - 1] : sMon;
  const sYr = String((s.y + 543) % 100).padStart(2, "0");
  const eYr = e ? String((e.y + 543) % 100).padStart(2, "0") : sYr;

  if (!e || (s.y === e.y && s.m === e.m && s.d === e.d)) {
    return `${sDow} ${s.d} ${sMon} ${sYr}`;
  }
  if (s.y === e.y && s.m === e.m) {
    return `${sDow}-${eDow} ${s.d}-${e.d} ${sMon} ${sYr}`;
  }
  if (s.y === e.y) {
    return `${sDow} ${s.d} ${sMon} - ${eDow} ${e.d} ${eMon} ${eYr}`;
  }
  return `${sDow} ${s.d} ${sMon} ${sYr} - ${eDow} ${e.d} ${eMon} ${eYr}`;
}

/**
 * แยกชื่อและนามสกุลออกเป็น 2 คอลัมน์ (จัดเรียงนามสกุลตรงแนวตั้งเหมือนต้นฉบับ Excel ทางการ)
 */
function splitFirstAndLastName(fullName) {
  const clean = String(fullName || "").trim();
  if (!clean) return { first: "-", last: "" };
  const parts = clean.split(/\s+/);
  if (parts.length <= 1) return { first: clean, last: "" };
  const last = parts.pop();
  const first = parts.join(" ");
  return { first, last };
}

function getFullRoundDates(fiscalYear, round) {
  const prevYear = fiscalYear - 1;
  const prevBE = prevYear + 543;
  const currBE = fiscalYear + 543;

  if (Number(round) === 2) {
    return {
      round: 2,
      startDate: `${fiscalYear}-04-01`,
      endDate: `${fiscalYear}-09-30`,
      thaiRangeTitle: `วันที่ 1 เมษายน ${currBE}  ถึงวันที่  30 กันยายน ${currBE}`,
    };
  }
  return {
    round: 1,
    startDate: `${prevYear}-10-01`,
    endDate: `${fiscalYear}-03-31`,
    thaiRangeTitle: `วันที่ 1 ตุลาคม ${prevBE}  ถึงวันที่  31 มีนาคม ${currBE}`,
  };
}

/**
 * สร้างไฟล์ Excel (.xlsx) ตามแบบฟอร์มต้นฉบับ มกส.:
 * "แบบสรุปและรายงานสถิติ การขาด ลา มาสาย ของบุคลากร ตามรอบการประเมินผลการปฏิบัติงาน"
 */
async function buildEvaluationExcelBuffer(pool, options = {}) {
  const {
    fiscalYear: reqFiscalYear,
    round: reqRound,
    scope = "all", // 'all' | 'me'
    requestUser,
    departmentId = null,
  } = options;

  const nowPeriod = getFiscalPeriodFromDate(new Date());
  const fiscalYear = reqFiscalYear ? parseInt(reqFiscalYear, 10) : nowPeriod.fiscalYear;
  const round = reqRound ? parseInt(reqRound, 10) : nowPeriod.currentRound;
  const range = getFullRoundDates(fiscalYear, round);

  // 1. ดึงรายชื่อบุคลากรตามขอบเขต
  const userConditions = [];
  const userParams = [];

  if (scope === "me" || requestUser?.role === "lecturer") {
    userParams.push(requestUser.id);
    userConditions.push(`u.id = $${userParams.length}`);
  } else if (departmentId) {
    userParams.push(departmentId);
    userConditions.push(`u.department_id = $${userParams.length}`);
  } else if (requestUser?.role === "head" && requestUser?.department_id) {
    userParams.push(requestUser.department_id);
    userConditions.push(`u.department_id = $${userParams.length}`);
  }

  const userWhere = userConditions.length ? `WHERE ${userConditions.join(" AND ")}` : "";
  const usersRes = await pool.query(
    `SELECT u.id, u.full_name, u.position, u.role, d.name AS department_name
     FROM users u
     LEFT JOIN departments d ON d.id = u.department_id
     ${userWhere}
     ORDER BY u.id ASC`,
    userParams
  );
  const users = usersRes.rows;

  // 2. ดึงใบลาที่อนุมัติแล้วในช่วงรอบประเมิน 6 เดือน (รองรับทั้ง PostgreSQL และ SQLite)
  const userIdSet = new Set(users.map((u) => Number(u.id)));
  let leaves = [];
  let lateMap = new Map();

  if (userIdSet.size > 0) {
    const leavesRes = await pool.query(
      `SELECT lr.user_id,
              TO_CHAR(lr.start_date, 'YYYY-MM-DD') AS start_date,
              TO_CHAR(lr.end_date, 'YYYY-MM-DD') AS end_date,
              lr.days_count AS days_count,
              lt.name AS leave_type_name
       FROM leave_requests lr
       JOIN leave_types lt ON lt.id = lr.leave_type_id
       WHERE lr.status = 'approved'
         AND substr(CAST(lr.start_date AS TEXT), 1, 10) >= $1
         AND substr(CAST(lr.start_date AS TEXT), 1, 10) <= $2
       ORDER BY lr.start_date ASC`,
      [range.startDate, range.endDate]
    );
    leaves = (leavesRes.rows || []).filter((l) => userIdSet.has(Number(l.user_id)));

    try {
      const lateRes = await pool.query(
        `SELECT user_id, late_count
         FROM salary_eval_records
         WHERE fiscal_year = $1
           AND round = $2`,
        [fiscalYear, round]
      );
      for (const r of lateRes.rows || []) {
        if (userIdSet.has(Number(r.user_id))) {
          lateMap.set(Number(r.user_id), Number(r.late_count) || 0);
        }
      }
    } catch {
      // ignore if table not ready
    }
  }

  // Group leaves by user_id
  const leavesByUser = new Map();
  for (const l of leaves) {
    if (!leavesByUser.has(l.user_id)) leavesByUser.set(l.user_id, []);
    leavesByUser.get(l.user_id).push(l);
  }

  // 3. สร้าง Workbook ด้วย ExcelJS
  const workbook = new ExcelJS.Workbook();
  workbook.creator = requestUser?.full_name || "คณะวิศวกรรมศาสตร์และเทคโนโลยีอุตสาหกรรม มกส.";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("สรุปสถิติการลา", {
    views: [{ showGridLines: true }],
    pageSetup: {
      paperSize: 9, // A4
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 1,
      horizontalCentered: true,
      margins: {
        left: 0.3,
        right: 0.3,
        top: 0.45,
        bottom: 0.45,
        header: 0.2,
        footer: 0.2,
      },
    },
  });

  // คำนวณความกว้างช่องชื่อและนามสกุลให้พอดีและกว้างสวยงาม
  let maxFirstLen = 14;
  let maxLastLen = 14;
  for (const u of users) {
    const { first, last } = splitFirstAndLastName(u.full_name);
    if (first.length > maxFirstLen) maxFirstLen = first.length;
    if (last.length > maxLastLen) maxLastLen = last.length;
  }
  const firstColWidth = Math.max(18, Math.min(28, maxFirstLen + 4));
  const lastColWidth = Math.max(20, Math.min(30, maxLastLen + 5));

  // Column Widths (17 columns: A to Q — โดย B=ชื่อ, C=นามสกุล ไม่มีเส้นคั่นกลาง)
  sheet.columns = [
    { key: "no", width: 7 },                 // A: ลำดับ
    { key: "first_name", width: firstColWidth }, // B: ชื่อ
    { key: "last_name", width: lastColWidth },   // C: นามสกุล
    { key: "sick_cnt", width: 6.5 },         // D: ลาป่วย ครั้ง
    { key: "sick_day", width: 20 },          // E: ลาป่วย วัน
    { key: "per_cnt", width: 6.5 },          // F: ลากิจ ครั้ง
    { key: "per_day", width: 20 },           // G: ลากิจ วัน
    { key: "tot_cnt", width: 10.5 },         // H: รวมลาป่วยและลากิจ ครั้ง
    { key: "tot_day", width: 10.5 },         // I: รวมลาป่วยและลากิจ วัน
    { key: "vac_cnt", width: 6.5 },          // J: ลาพักผ่อน ครั้ง
    { key: "vac_day", width: 18 },           // K: ลาพักผ่อน วัน
    { key: "oth_cnt", width: 6 },            // L: ลาอื่นๆ ครั้ง
    { key: "oth_day", width: 7.5 },          // M: ลาอื่นๆ วัน
    { key: "late_day", width: 14 },          // N: มาสาย วัน
    { key: "late_time", width: 11 },         // O: มาสาย เวลา
    { key: "abs_day", width: 14.5 },         // P: ขาดราชการ วัน
    { key: "remark", width: 15 },            // Q: หมายเหตุ
  ];

  // ใช้ฟอนต์ Cordia New (มีติดเครื่อง Windows ทุกเครื่องและตรงกับต้นฉบับ PDF เป๊ะ)
  const FONT_FAMILY = "Cordia New";
  const titleFont = { name: FONT_FAMILY, size: 17, bold: true };
  const subtitleFont = { name: FONT_FAMILY, size: 16, bold: true };
  const headerFont = { name: FONT_FAMILY, size: 15, bold: true };
  const baseFont = { name: FONT_FAMILY, size: 15 };
  const boldFont = { name: FONT_FAMILY, size: 15, bold: true };
  const subDetailFont = { name: FONT_FAMILY, size: 14 };
  const footerFont = { name: FONT_FAMILY, size: 14 };

  const thinLine = { style: "thin", color: { argb: "FF000000" } };
  const medLine = { style: "medium", color: { argb: "FF000000" } };

  // === Title Rows (1-4) ===
  const titleLines = [
    "แบบสรุปและรายงานสถิติ การขาด ลา มาสาย ของบุคลากร ตามรอบการประเมินผลการปฏิบัติงาน",
    range.thaiRangeTitle,
    "พนักงานในสถาบันอุดมศึกษา",
    "สังกัด  คณะวิศวกรรมศาสตร์และเทคโนโลยีอุตสาหกรรม  มหาวิทยาลัยกาฬสินธุ์",
  ];

  titleLines.forEach((text, i) => {
    const rowIdx = i + 1;
    sheet.mergeCells(`A${rowIdx}:Q${rowIdx}`);
    const cell = sheet.getCell(`A${rowIdx}`);
    cell.value = text;
    cell.font = i === 0 ? titleFont : subtitleFont;
    cell.alignment = { horizontal: "center", vertical: "middle" };
    sheet.getRow(rowIdx).height = 24;
  });

  // Row 5: ช่องว่างหายใจเล็กน้อยระหว่างหัวเรื่องกับตาราง
  sheet.getRow(5).height = 8;

  // === Table Grouped Headers (Rows 6-7) ===
  sheet.mergeCells("A6:A7");
  sheet.getCell("A6").value = "ลำดับ";

  sheet.mergeCells("B6:C7");
  sheet.getCell("B6").value = "ชื่อ - สกุล";

  sheet.mergeCells("D6:E6");
  sheet.getCell("D6").value = "ลาป่วย";
  sheet.getCell("D7").value = "ครั้ง";
  sheet.getCell("E7").value = "วัน";

  sheet.mergeCells("F6:G6");
  sheet.getCell("F6").value = "ลากิจ";
  sheet.getCell("F7").value = "ครั้ง";
  sheet.getCell("G7").value = "วัน";

  sheet.mergeCells("H6:I6");
  sheet.getCell("H6").value = "รวมลาป่วยและลากิจ";
  sheet.getCell("H7").value = "ครั้ง";
  sheet.getCell("I7").value = "วัน";

  sheet.mergeCells("J6:K6");
  sheet.getCell("J6").value = "ลาพักผ่อน";
  sheet.getCell("J7").value = "ครั้ง";
  sheet.getCell("K7").value = "วัน";

  sheet.mergeCells("L6:M6");
  sheet.getCell("L6").value = "ลาอื่นๆ";
  sheet.getCell("L7").value = "ครั้ง";
  sheet.getCell("M7").value = "วัน";

  sheet.mergeCells("N6:O6");
  sheet.getCell("N6").value = "มาสาย";
  sheet.getCell("N7").value = "วัน";
  sheet.getCell("O7").value = "เวลา";

  sheet.getCell("P6").value = "ขาดราชการ";
  sheet.getCell("P7").value = "วัน";

  sheet.mergeCells("Q6:Q7");
  sheet.getCell("Q6").value = "หมายเหตุ";

  sheet.getRow(6).height = 28;
  sheet.getRow(7).height = 25;

  for (let r = 6; r <= 7; r++) {
    const row = sheet.getRow(r);
    for (let c = 1; c <= 17; c++) {
      const cell = row.getCell(c);
      cell.font = headerFont;
      cell.alignment = { horizontal: "center", vertical: "middle", wrapText: false };
      cell.border = {
        top: r === 6 ? medLine : thinLine,
        bottom: r === 7 ? medLine : thinLine,
        left: c === 1 ? medLine : thinLine,
        right: c === 17 ? medLine : thinLine,
      };
    }
  }

  // Helper จัดเส้นขอบให้แต่ละแถวข้อมูล (ซ่อนเส้นแนวตั้งระหว่างคอลัมน์ B กับ C)
  const applyDataRowBorders = (row, isLastRowOfTable = false) => {
    for (let c = 1; c <= 17; c++) {
      const cell = row.getCell(c);
      cell.border = {
        top: thinLine,
        bottom: isLastRowOfTable ? medLine : thinLine,
        left: c === 1 ? medLine : c === 3 ? undefined : thinLine,
        right: c === 17 ? medLine : c === 2 ? undefined : thinLine,
      };
    }
  };

  // === Data Rows per Employee ===
  let currentRow = 8;

  users.forEach((emp, idx) => {
    const empLeaves = leavesByUser.get(emp.id) || [];

    const sickItems = [];
    const personalItems = [];
    const vacationItems = [];
    const otherItems = [];

    for (const l of empLeaves) {
      const t = l.leave_type_name || "";
      if (t.includes("ป่วย")) sickItems.push(l);
      else if (t.includes("กิจ")) personalItems.push(l);
      else if (t.includes("พักผ่อน") || t.includes("พักร้อน")) vacationItems.push(l);
      else otherItems.push(l);
    }

    const sumDays = (arr) => arr.reduce((acc, x) => acc + (Number(x.days_count) || 0), 0);

    const sickCnt = sickItems.length;
    const sickDays = sumDays(sickItems);
    const perCnt = personalItems.length;
    const perDays = sumDays(personalItems);
    const totSPCnt = sickCnt + perCnt;
    const totSPDays = sickDays + perDays;
    const vacCnt = vacationItems.length;
    const vacDays = sumDays(vacationItems);
    const othCnt = otherItems.length;
    const othDays = sumDays(otherItems);
    const lateCount = lateMap.get(Number(emp.id)) || 0;

    const isExceeded =
      totSPCnt > EVAL_LIMITS.MAX_LEAVE_TIMES ||
      totSPDays > EVAL_LIMITS.MAX_LEAVE_DAYS ||
      lateCount > EVAL_LIMITS.MAX_LATE_TIMES;

    const remarkText = isExceeded ? "เกินเกณฑ์ (มีผลเลื่อนขั้นเงินเดือน)" : "";
    const { first, last } = splitFirstAndLastName(emp.full_name);

    const maxDetails = Math.max(
      sickItems.length,
      personalItems.length,
      vacationItems.length,
      otherItems.length
    );
    const isLastEmployee = idx === users.length - 1;

    // Main summary row for this employee
    const mainRow = sheet.getRow(currentRow);
    mainRow.height = 28;

    mainRow.getCell(1).value = idx + 1;
    mainRow.getCell(2).value = first;
    mainRow.getCell(3).value = last;
    mainRow.getCell(4).value = sickCnt > 0 ? sickCnt : "";
    mainRow.getCell(5).value = sickDays > 0 ? sickDays : "";
    mainRow.getCell(6).value = perCnt > 0 ? perCnt : "";
    mainRow.getCell(7).value = perDays > 0 ? perDays : "";
    mainRow.getCell(8).value = totSPCnt > 0 ? totSPCnt : "-";
    mainRow.getCell(9).value = totSPDays > 0 ? totSPDays : "-";
    mainRow.getCell(10).value = vacCnt > 0 ? vacCnt : "";
    mainRow.getCell(11).value = vacDays > 0 ? vacDays : "";
    mainRow.getCell(12).value = othCnt > 0 ? othCnt : "";
    mainRow.getCell(13).value = othDays > 0 ? othDays : "";
    mainRow.getCell(14).value = lateCount > 0 ? `${lateCount} ครั้ง` : "";
    mainRow.getCell(15).value = "";
    mainRow.getCell(16).value = "";
    mainRow.getCell(17).value = remarkText;

    for (let c = 1; c <= 17; c++) {
      const cell = mainRow.getCell(c);
      cell.font =
        c === 8 || c === 9
          ? totSPCnt > 0
            ? boldFont
            : baseFont
          : c === 17 && isExceeded
          ? { name: FONT_FAMILY, size: 13, bold: true, color: { argb: "FFB91C1C" } }
          : baseFont;
      cell.alignment = {
        horizontal: c === 2 || c === 3 ? "left" : "center",
        vertical: "middle",
        indent: c === 2 ? 1 : 0,
        wrapText: c === 17,
      };
    }
    applyDataRowBorders(mainRow, isLastEmployee && maxDetails === 0);

    currentRow++;

    // Sub-rows listing each individual leave date range under its column
    for (let i = 0; i < maxDetails; i++) {
      const subRow = sheet.getRow(currentRow);
      subRow.height = 25;

      if (sickItems[i]) {
        subRow.getCell(5).value = formatShortThaiLeaveRange(sickItems[i].start_date, sickItems[i].end_date);
      }
      if (personalItems[i]) {
        subRow.getCell(7).value = formatShortThaiLeaveRange(personalItems[i].start_date, personalItems[i].end_date);
      }
      if (vacationItems[i]) {
        subRow.getCell(11).value = formatShortThaiLeaveRange(vacationItems[i].start_date, vacationItems[i].end_date);
      }
      if (otherItems[i]) {
        subRow.getCell(13).value = formatShortThaiLeaveRange(otherItems[i].start_date, otherItems[i].end_date);
      }

      for (let c = 1; c <= 17; c++) {
        const cell = subRow.getCell(c);
        cell.font = subDetailFont;
        cell.alignment = { horizontal: "center", vertical: "middle" };
      }
      applyDataRowBorders(subRow, isLastEmployee && i === maxDetails - 1);

      currentRow++;
    }
  });

  // === Footer Row: ผู้จัดทำข้อมูล ===
  sheet.getRow(currentRow).height = 8;
  const footerRowIdx = currentRow + 1;
  sheet.mergeCells(`L${footerRowIdx}:Q${footerRowIdx}`);
  const footerCell = sheet.getCell(`L${footerRowIdx}`);
  footerCell.value = `ผู้จัดทำข้อมูล : ${requestUser?.full_name || "ผู้ดูแลระบบ คณะวิศวกรรมศาสตร์"}`;
  footerCell.font = footerFont;
  footerCell.alignment = { horizontal: "right", vertical: "middle" };
  sheet.getRow(footerRowIdx).height = 24;

  const buffer = await workbook.xlsx.writeBuffer();
  return {
    buffer,
    filename: `แบบสรุปสถิติการขาด_ลา_มาสาย_รอบ${round}_ปีงบ${fiscalYear + 543}_มกส.xlsx`,
  };
}

module.exports = {
  buildEvaluationExcelBuffer,
  formatShortThaiLeaveRange,
};
