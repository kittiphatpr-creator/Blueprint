const ExcelJS = require("exceljs");
const { getFiscalPeriodFromDate, EVAL_LIMITS } = require("./salaryEvaluation");

const THAI_WEEKDAYS_SHORT = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"];
const THAI_MONTHS_SHORT = [
  "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.",
  "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค.",
];
const THAI_MONTHS_FULL = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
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

function getFullRoundDates(fiscalYear, round) {
  const prevYear = fiscalYear - 1;
  const prevBE = prevYear + 543;
  const currBE = fiscalYear + 543;

  if (Number(round) === 2) {
    return {
      round: 2,
      startDate: `${fiscalYear}-04-01`,
      endDate: `${fiscalYear}-09-30`,
      thaiRangeTitle: `วันที่ 1 เมษายน ${currBE} ถึงวันที่ 30 กันยายน ${currBE}`,
    };
  }
  return {
    round: 1,
    startDate: `${prevYear}-10-01`,
    endDate: `${fiscalYear}-03-31`,
    thaiRangeTitle: `วันที่ 1 ตุลาคม ${prevBE} ถึงวันที่ 31 มีนาคม ${currBE}`,
  };
}

/**
 * สร้างไฟล์ Excel (.xlsx) ตามแบบฟอร์ม:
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

  // 2. ดึงใบลาที่อนุมัติแล้วในช่วงรอบประเมิน 6 เดือน
  const userIds = users.map((u) => u.id);
  let leaves = [];
  let lateMap = new Map();

  if (userIds.length > 0) {
    const leavesRes = await pool.query(
      `SELECT lr.user_id,
              TO_CHAR(lr.start_date, 'YYYY-MM-DD') AS start_date,
              TO_CHAR(lr.end_date, 'YYYY-MM-DD') AS end_date,
              lr.days_count::float AS days_count,
              lt.name AS leave_type_name
       FROM leave_requests lr
       JOIN leave_types lt ON lt.id = lr.leave_type_id
       WHERE lr.status = 'approved'
         AND lr.user_id = ANY($1::int[])
         AND lr.start_date >= $2::date
         AND lr.start_date <= $3::date
       ORDER BY lr.start_date ASC`,
      [userIds, range.startDate, range.endDate]
    );
    leaves = leavesRes.rows;

    try {
      const lateRes = await pool.query(
        `SELECT user_id, late_count
         FROM salary_eval_records
         WHERE user_id = ANY($1::int[])
           AND fiscal_year = $2
           AND round = $3`,
        [userIds, fiscalYear, round]
      );
      for (const r of lateRes.rows) {
        lateMap.set(Number(r.user_id), Number(r.late_count) || 0);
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
    pageSetup: {
      paperSize: 9, // A4
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: {
        left: 0.35,
        right: 0.35,
        top: 0.45,
        bottom: 0.45,
        header: 0.2,
        footer: 0.2,
      },
    },
  });

  // คำนวณความกว้างช่อง "ชื่อ - สกุล" ให้กว้างพอดีกับชื่อที่ยาวที่สุด (ขั้นต่ำ 44)
  const longestNameLen = users.reduce(
    (max, u) => Math.max(max, String(u.full_name || "").length),
    0
  );
  const nameColWidth = Math.max(44, longestNameLen + 12);

  // Column Widths (16 columns: A to P)
  sheet.columns = [
    { key: "no", width: 7 },              // A: ลำดับ
    { key: "name", width: nameColWidth }, // B: ชื่อ - สกุล (ขยายกว้างพิเศษรองรับชื่อ-ตำแหน่งยาว)
    { key: "sick_cnt", width: 6 },   // C: ลาป่วย ครั้ง
    { key: "sick_day", width: 18 },  // D: ลาป่วย วัน
    { key: "per_cnt", width: 6 },    // E: ลากิจ ครั้ง
    { key: "per_day", width: 18 },   // F: ลากิจ วัน
    { key: "tot_cnt", width: 7.5 },  // G: รวมลาป่วยและลากิจ ครั้ง
    { key: "tot_day", width: 7.5 },  // H: รวมลาป่วยและลากิจ วัน
    { key: "vac_cnt", width: 6 },    // I: ลาพักผ่อน ครั้ง
    { key: "vac_day", width: 18 },   // J: ลาพักผ่อน วัน
    { key: "oth_cnt", width: 6 },    // K: ลาอื่นๆ ครั้ง
    { key: "oth_day", width: 13 },   // L: ลาอื่นๆ วัน
    { key: "late_day", width: 13 },  // M: มาสาย วัน
    { key: "late_time", width: 10 }, // N: มาสาย เวลา
    { key: "abs_day", width: 10 },   // O: ขาดราชการ วัน
    { key: "remark", width: 18 },    // P: หมายเหตุ
  ];

  const baseFont = { name: "TH Sarabun New", size: 14 };
  const boldFont = { name: "TH Sarabun New", size: 14, bold: true };
  const titleFont = { name: "TH Sarabun New", size: 16, bold: true };
  const subDetailFont = { name: "TH Sarabun New", size: 13 };
  const thinBorder = {
    top: { style: "thin", color: { argb: "FF000000" } },
    left: { style: "thin", color: { argb: "FF000000" } },
    bottom: { style: "thin", color: { argb: "FF000000" } },
    right: { style: "thin", color: { argb: "FF000000" } },
  };
  const headerBorder = {
    top: { style: "medium", color: { argb: "FF000000" } },
    left: { style: "thin", color: { argb: "FF000000" } },
    bottom: { style: "medium", color: { argb: "FF000000" } },
    right: { style: "thin", color: { argb: "FF000000" } },
  };

  // === Title Rows (1-4) ===
  const titleLines = [
    "แบบสรุปและรายงานสถิติ การขาด ลา มาสาย ของบุคลากร ตามรอบการประเมินผลการปฏิบัติงาน",
    range.thaiRangeTitle,
    "พนักงานในสถาบันอุดมศึกษา",
    "สังกัด  คณะวิศวกรรมศาสตร์และเทคโนโลยีอุตสาหกรรม  มหาวิทยาลัยกาฬสินธุ์",
  ];

  titleLines.forEach((text, i) => {
    const rowIdx = i + 1;
    sheet.mergeCells(`A${rowIdx}:P${rowIdx}`);
    const cell = sheet.getCell(`A${rowIdx}`);
    cell.value = text;
    cell.font = i === 0 ? titleFont : boldFont;
    cell.alignment = { horizontal: "center", vertical: "middle" };
    sheet.getRow(rowIdx).height = 22;
  });

  // === Table Grouped Headers (Rows 5-6) ===
  sheet.mergeCells("A5:A6");
  sheet.getCell("A5").value = "ลำดับ";

  sheet.mergeCells("B5:B6");
  sheet.getCell("B5").value = "ชื่อ - สกุล";

  sheet.mergeCells("C5:D5");
  sheet.getCell("C5").value = "ลาป่วย";
  sheet.getCell("C6").value = "ครั้ง";
  sheet.getCell("D6").value = "วัน";

  sheet.mergeCells("E5:F5");
  sheet.getCell("E5").value = "ลากิจ";
  sheet.getCell("E6").value = "ครั้ง";
  sheet.getCell("F6").value = "วัน";

  sheet.mergeCells("G5:H5");
  sheet.getCell("G5").value = "รวมลาป่วยและลากิจ";
  sheet.getCell("G6").value = "ครั้ง";
  sheet.getCell("H6").value = "วัน";

  sheet.mergeCells("I5:J5");
  sheet.getCell("I5").value = "ลาพักผ่อน";
  sheet.getCell("I6").value = "ครั้ง";
  sheet.getCell("J6").value = "วัน";

  sheet.mergeCells("K5:L5");
  sheet.getCell("K5").value = "ลาอื่นๆ";
  sheet.getCell("K6").value = "ครั้ง";
  sheet.getCell("L6").value = "วัน";

  sheet.mergeCells("M5:N5");
  sheet.getCell("M5").value = "มาสาย";
  sheet.getCell("M6").value = "วัน";
  sheet.getCell("N6").value = "เวลา";

  sheet.getCell("O5").value = "ขาดราชการ";
  sheet.getCell("O6").value = "วัน";

  sheet.mergeCells("P5:P6");
  sheet.getCell("P5").value = "หมายเหตุ";

  sheet.getRow(5).height = 22;
  sheet.getRow(6).height = 20;

  for (let r = 5; r <= 6; r++) {
    const row = sheet.getRow(r);
    for (let c = 1; c <= 16; c++) {
      const cell = row.getCell(c);
      cell.font = boldFont;
      cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
      cell.border = {
        top: { style: r === 5 ? "medium" : "thin", color: { argb: "FF000000" } },
        bottom: { style: r === 6 ? "medium" : "thin", color: { argb: "FF000000" } },
        left: { style: "thin", color: { argb: "FF000000" } },
        right: { style: "thin", color: { argb: "FF000000" } },
      };
    }
  }

  // === Data Rows per Employee ===
  let currentRow = 7;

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

    // Main summary row for this employee
    const mainRow = sheet.getRow(currentRow);
    mainRow.height = 22;

    mainRow.getCell(1).value = idx + 1;
    mainRow.getCell(2).value = emp.full_name || "-";
    mainRow.getCell(3).value = sickCnt > 0 ? sickCnt : "";
    mainRow.getCell(4).value = sickDays > 0 ? sickDays : "";
    mainRow.getCell(5).value = perCnt > 0 ? perCnt : "";
    mainRow.getCell(6).value = perDays > 0 ? perDays : "";
    mainRow.getCell(7).value = totSPCnt > 0 ? totSPCnt : "-";
    mainRow.getCell(8).value = totSPDays > 0 ? totSPDays : "-";
    mainRow.getCell(9).value = vacCnt > 0 ? vacCnt : "";
    mainRow.getCell(10).value = vacDays > 0 ? vacDays : "";
    mainRow.getCell(11).value = othCnt > 0 ? othCnt : "";
    mainRow.getCell(12).value = othDays > 0 ? othDays : "";
    mainRow.getCell(13).value = lateCount > 0 ? `${lateCount} ครั้ง` : "";
    mainRow.getCell(14).value = "";
    mainRow.getCell(15).value = "";
    mainRow.getCell(16).value = remarkText;

    for (let c = 1; c <= 16; c++) {
      const cell = mainRow.getCell(c);
      cell.font =
        c === 7 || c === 8
          ? boldFont
          : c === 16 && isExceeded
          ? { name: "TH Sarabun New", size: 13, bold: true, color: { argb: "FFB91C1C" } }
          : baseFont;
      cell.alignment = {
        horizontal: c === 2 ? "left" : "center",
        vertical: "middle",
        indent: c === 2 ? 1 : 0,
        wrapText: c === 16,
      };
      cell.border = thinBorder;
    }

    currentRow++;

    // Sub-rows listing each individual leave date range under its column (exact PDF style!)
    const maxDetails = Math.max(
      sickItems.length,
      personalItems.length,
      vacationItems.length,
      otherItems.length
    );

    for (let i = 0; i < maxDetails; i++) {
      const subRow = sheet.getRow(currentRow);
      subRow.height = 20;

      if (sickItems[i]) {
        subRow.getCell(4).value = formatShortThaiLeaveRange(sickItems[i].start_date, sickItems[i].end_date);
      }
      if (personalItems[i]) {
        subRow.getCell(6).value = formatShortThaiLeaveRange(personalItems[i].start_date, personalItems[i].end_date);
      }
      if (vacationItems[i]) {
        subRow.getCell(10).value = formatShortThaiLeaveRange(vacationItems[i].start_date, vacationItems[i].end_date);
      }
      if (otherItems[i]) {
        subRow.getCell(12).value = formatShortThaiLeaveRange(otherItems[i].start_date, otherItems[i].end_date);
      }

      for (let c = 1; c <= 16; c++) {
        const cell = subRow.getCell(c);
        cell.font = subDetailFont;
        cell.alignment = { horizontal: "center", vertical: "middle" };
        cell.border = thinBorder;
      }

      currentRow++;
    }
  });

  // === Footer Row: ผู้จัดทำข้อมูล ===
  const footerRowIdx = currentRow + 1;
  sheet.mergeCells(`K${footerRowIdx}:P${footerRowIdx}`);
  const footerCell = sheet.getCell(`K${footerRowIdx}`);
  footerCell.value = `ผู้จัดทำข้อมูล : ${requestUser?.full_name || "ผู้ดูแลระบบ คณะวิศวกรรมศาสตร์"}`;
  footerCell.font = baseFont;
  footerCell.alignment = { horizontal: "right", vertical: "middle" };
  sheet.getRow(footerRowIdx).height = 22;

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
