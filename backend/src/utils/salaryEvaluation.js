/**
 * เครื่องมือคำนวณรอบประเมินเลื่อนขั้นเงินเดือน (ปีงบประมาณ 1 ต.ค. - 30 ก.ย. แบ่ง 2 รอบ รอบละ 6 เดือน)
 * - รอบที่ 1: 1 ตุลาคม (FY-1) - 31 มีนาคม (FY)
 * - รอบที่ 2: 1 เมษายน (FY) - 30 กันยายน (FY)
 *
 * เกณฑ์ต่อรอบประเมิน (6 เดือน):
 * - ลาป่วย + ลากิจส่วนตัว ไม่เกิน 8 ครั้ง และไม่เกิน 23 วัน
 * - มาสาย ไม่เกิน 9 ครั้ง
 * * ถ้าเกินนี้มีผลกับการเลื่อนขั้นเงินเดือน
 */

const EVAL_LIMITS = {
  MAX_LEAVE_TIMES: 8,
  MAX_LEAVE_DAYS: 23,
  MAX_LATE_TIMES: 9,
};

function getFiscalPeriodFromDate(dateInput = new Date()) {
  let y, m;
  if (typeof dateInput === "string" && /^\d{4}-\d{2}-\d{2}/.test(dateInput)) {
    const parts = dateInput.split("T")[0].split("-").map(Number);
    y = parts[0];
    m = parts[1];
  } else {
    const d = new Date(dateInput);
    y = d.getFullYear();
    m = d.getMonth() + 1;
  }

  if (m >= 10) {
    return { fiscalYear: y + 1, currentRound: 1 };
  }
  if (m <= 3) {
    return { fiscalYear: y, currentRound: 1 };
  }
  return { fiscalYear: y, currentRound: 2 };
}

function getRoundRange(fiscalYear, round) {
  const prevYear = fiscalYear - 1;
  const prevBE = prevYear + 543;
  const currBE = fiscalYear + 543;

  if (round === 1) {
    return {
      round: 1,
      startDate: `${prevYear}-10-01`,
      endDate: `${fiscalYear}-03-31`,
      label: `รอบที่ 1 (1 ต.ค. ${prevBE} - 31 มี.ค. ${currBE})`,
      shortLabel: `รอบที่ 1 (ต.ค. ${String(prevBE).slice(-2)} - มี.ค. ${String(currBE).slice(-2)})`,
    };
  }
  return {
    round: 2,
    startDate: `${fiscalYear}-04-01`,
    endDate: `${fiscalYear}-09-30`,
    label: `รอบที่ 2 (1 เม.ย. ${currBE} - 30 ก.ย. ${currBE})`,
    shortLabel: `รอบที่ 2 (เม.ย. ${String(currBE).slice(-2)} - ก.ย. ${String(currBE).slice(-2)})`,
  };
}

let tableEnsured = false;
async function ensureEvalTable(pool) {
  if (tableEnsured) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS salary_eval_records (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        fiscal_year INTEGER NOT NULL,
        round INTEGER NOT NULL CHECK (round IN (1, 2)),
        late_count INTEGER NOT NULL DEFAULT 0,
        updated_at TIMESTAMP DEFAULT NOW(),
        UNIQUE(user_id, fiscal_year, round)
      );
    `);
    tableEnsured = true;
  } catch (err) {
    // Ignore SQLite syntax fallback if running locally on SQLite
    console.warn("ensureEvalTable warning:", err.message);
  }
}

async function computeRoundStats(pool, userId, fiscalYear, round) {
  const range = getRoundRange(fiscalYear, round);

  const leaveRes = await pool.query(
    `SELECT COUNT(*) AS leave_times,
            COALESCE(SUM(lr.days_count), 0) AS leave_days
     FROM leave_requests lr
     JOIN leave_types lt ON lt.id = lr.leave_type_id
     WHERE lr.user_id = $1
       AND lr.status = 'approved'
       AND (lt.name LIKE '%ป่วย%' OR lt.name LIKE '%กิจ%')
       AND substr(CAST(lr.start_date AS TEXT), 1, 10) >= $2
       AND substr(CAST(lr.start_date AS TEXT), 1, 10) <= $3`,
    [userId, range.startDate, range.endDate]
  );

  let lateCount = 0;
  try {
    const lateRes = await pool.query(
      `SELECT late_count FROM salary_eval_records
       WHERE user_id = $1 AND fiscal_year = $2 AND round = $3`,
      [userId, fiscalYear, round]
    );
    if (lateRes.rows.length > 0) {
      lateCount = Number(lateRes.rows[0].late_count) || 0;
    }
  } catch {
    lateCount = 0;
  }

  const sickPersonalTimes = Number(leaveRes.rows[0]?.leave_times) || 0;
  const sickPersonalDays = Number(leaveRes.rows[0]?.leave_days) || 0;

  const isLeaveTimesExceeded = sickPersonalTimes > EVAL_LIMITS.MAX_LEAVE_TIMES;
  const isLeaveDaysExceeded = sickPersonalDays > EVAL_LIMITS.MAX_LEAVE_DAYS;
  const isLeaveExceeded = isLeaveTimesExceeded || isLeaveDaysExceeded;
  const isLateExceeded = lateCount > EVAL_LIMITS.MAX_LATE_TIMES;

  return {
    ...range,
    sick_personal_times: sickPersonalTimes,
    sick_personal_days: sickPersonalDays,
    late_count: lateCount,
    max_leave_times: EVAL_LIMITS.MAX_LEAVE_TIMES,
    max_leave_days: EVAL_LIMITS.MAX_LEAVE_DAYS,
    max_late_times: EVAL_LIMITS.MAX_LATE_TIMES,
    is_leave_times_exceeded: isLeaveTimesExceeded,
    is_leave_days_exceeded: isLeaveDaysExceeded,
    is_leave_exceeded: isLeaveExceeded,
    is_late_exceeded: isLateExceeded,
    has_salary_impact: isLeaveExceeded || isLateExceeded,
  };
}

async function getSalaryEvaluation(pool, userId, targetFiscalYear = null) {
  await ensureEvalTable(pool);

  const nowPeriod = getFiscalPeriodFromDate(new Date());
  const fiscalYear = targetFiscalYear ? parseInt(targetFiscalYear, 10) : nowPeriod.fiscalYear;
  const prevBE = fiscalYear - 1 + 543;
  const currBE = fiscalYear + 543;

  const [round1, round2] = await Promise.all([
    computeRoundStats(pool, userId, fiscalYear, 1),
    computeRoundStats(pool, userId, fiscalYear, 2),
  ]);

  const activeRound =
    fiscalYear === nowPeriod.fiscalYear ? nowPeriod.currentRound : 1;

  return {
    user_id: Number(userId),
    fiscal_year: fiscalYear,
    fiscal_year_be: currBE,
    fiscal_year_label: `ปีงบประมาณ พ.ศ. ${currBE} (1 ต.ค. ${prevBE} - 30 ก.ย. ${currBE})`,
    fiscal_start: `${fiscalYear - 1}-10-01`,
    fiscal_end: `${fiscalYear}-09-30`,
    current_round: activeRound,
    rounds: {
      1: round1,
      2: round2,
    },
    active: activeRound === 1 ? round1 : round2,
  };
}

async function upsertLateCount(pool, userId, fiscalYear, round, lateCount) {
  await ensureEvalTable(pool);
  const safeCount = Math.max(0, Math.round(Number(lateCount) || 0));
  const safeRound = Number(round) === 2 ? 2 : 1;
  const safeFiscalYear = parseInt(fiscalYear, 10) || getFiscalPeriodFromDate().fiscalYear;

  await pool.query(
    `INSERT INTO salary_eval_records (user_id, fiscal_year, round, late_count, updated_at)
     VALUES ($1, $2, $3, $4, NOW())
     ON CONFLICT (user_id, fiscal_year, round)
     DO UPDATE SET late_count = EXCLUDED.late_count, updated_at = NOW()`,
    [userId, safeFiscalYear, safeRound, safeCount]
  );

  return getSalaryEvaluation(pool, userId, safeFiscalYear);
}

module.exports = {
  EVAL_LIMITS,
  getFiscalPeriodFromDate,
  getSalaryEvaluation,
  upsertLateCount,
};
