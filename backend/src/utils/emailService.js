const nodemailer = require("nodemailer");

const SMTP_USER = process.env.EMAIL_USER || "kittiphat.pr@ksu.ac.th";
const SMTP_PASS = process.env.EMAIL_PASS || "nzuh naji xbds dhia";
const WEBHOOK_URL = process.env.EMAIL_WEBHOOK_URL || "https://script.google.com/macros/s/AKfycbzXmFRXTMEqKQ4iSDY0azyzcZcmFEsUmg1lDjIgpvovVzf71mtFRF6N_Y03rG2Boqww/exec";
const APP_URL = process.env.APP_URL || "https://engineering-faculty-app-qhvi.onrender.com";

/**
 * ส่งอีเมลแบบ Asynchronous รองรับทั้ง Google Apps Script Webhook (HTTPS) และ Nodemailer SMTP
 */
async function sendMail({ to, subject, html, text }) {
  if (!to) return;
  const recipients = Array.isArray(to) ? to.join(", ") : to;

  // 1. ถ้ามีการตั้งค่า EMAIL_WEBHOOK_URL (Google Apps Script Web App) ให้ส่งผ่าน HTTPS ซึ่งไม่โดนบล็อกพอร์ตบน Render
  if (WEBHOOK_URL) {
    try {
      const response = await fetch(WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: recipients,
          subject,
          html,
          text: text || subject,
        }),
        signal: AbortSignal.timeout(8000),
      });
      const resData = await response.json().catch(() => ({}));
      console.log(`[Email Webhook] ส่งอีเมลไปยัง ${recipients} สำเร็จ:`, resData);
      return { success: true, method: "webhook" };
    } catch (err) {
      console.error(`[Email Webhook Error] ไม่สามารถส่งผ่าน Webhook ไปยัง ${recipients}:`, err.message);
    }
  }

  // 2. ถ้าไม่มี Webhook หรือ Webhook ล้มเหลว ให้ใช้ Nodemailer SMTP (Port 587 STARTTLS)
  try {
    const transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 587,
      secure: false, // ใช้ STARTTLS
      auth: {
        user: SMTP_USER,
        pass: SMTP_PASS,
      },
      tls: {
        rejectUnauthorized: false,
      },
      connectionTimeout: 5000,
      greetingTimeout: 4000,
      socketTimeout: 5000,
    });

    const info = await transporter.sendMail({
      from: `"คณะวิศวกรรมศาสตร์ มกส." <${SMTP_USER}>`,
      to: recipients,
      subject,
      html,
      text: text || subject,
    });

    console.log(`[Email SMTP] ส่งอีเมลไปยัง ${recipients} สำเร็จ (Message ID: ${info.messageId})`);
    return { success: true, method: "smtp" };
  } catch (err) {
    console.error(`[Email SMTP Error] ไม่สามารถส่งไปยัง ${recipients}:`, err.message);
    return { success: false, error: err.message };
  }
}

/**
 * จัดรูปแบบวันที่เป็นภาษาไทยแบบปลอดภัยจาก Timezone (เช่น 2 ธ.ค. 2569)
 */
function formatThaiDate(dateStr) {
  if (!dateStr) return "-";
  const months = [
    "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.",
    "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค.",
  ];
  try {
    const str = String(dateStr).split("T")[0];
    const parts = str.split("-").map(Number);
    if (parts.length === 3 && !parts.some(isNaN)) {
      return `${parts[2]} ${months[parts[1] - 1] || ""} ${parts[0] + 543}`;
    }
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return String(dateStr);
    return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear() + 543}`;
  } catch {
    return String(dateStr);
  }
}

function formatThaiDateRange(startDate, endDate) {
  const s = formatThaiDate(startDate);
  const e = formatThaiDate(endDate || startDate);
  return `<span style="white-space: nowrap;">${s}</span><br/><span style="white-space: nowrap;">- ${e}</span>`;
}

/**
 * โครงสร้างอีเมลธีมสีแดงเลือดหมูพรีเมียม คณะวิศวกรรมศาสตร์ฯ มหาวิทยาลัยกาฬสินธุ์
 * รองรับหน้าจอมือถือ (Gmail iOS/Android) และคอมพิวเตอร์อย่างสวยงาม
 */
function buildCrimsonEmailTemplate({
  badgeText,
  badgeBg = "rgba(255,255,255,0.18)",
  badgeBorder = "rgba(255,255,255,0.35)",
  headline,
  greeting,
  introHtml,
  rows = [],
  ctaText,
  ctaUrl,
}) {
  const rowsHtml = rows
    .map((r, idx) => {
      const isLast = idx === rows.length - 1;
      const borderBottom = isLast ? "none" : "1px dashed #fecaca";
      return `
        <tr>
          <td style="padding: 10px 12px 10px 0; color: #7f1d1d; font-size: 13.5px; font-weight: 700; white-space: nowrap; vertical-align: top; width: 1%; border-bottom: ${borderBottom};">
            <span style="white-space: nowrap; display: inline-block;">${r.label}:</span>
          </td>
          <td style="padding: 10px 0; color: ${r.valueColor || "#1e293b"}; font-size: 14px; font-weight: ${r.bold ? "700" : "500"}; line-height: 1.55; vertical-align: top; border-bottom: ${borderBottom};">
            ${r.value}
          </td>
        </tr>
      `;
    })
    .join("");

  return `
  <!DOCTYPE html>
  <html lang="th">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  </head>
  <body style="margin: 0; padding: 0; background-color: #fdf2f2; font-family: 'Sarabun', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Tahoma, sans-serif; color: #1e293b; -webkit-text-size-adjust: 100%;">
    <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background-color: #fdf2f2; padding: 14px 8px;">
      <tr>
        <td align="center">
          <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width: 520px; width: 100%; background-color: #ffffff; border-radius: 20px; overflow: hidden; border: 1px solid #fecaca; box-shadow: 0 10px 30px rgba(127, 29, 29, 0.12);">
            
            <!-- Top Gold Accent Strip -->
            <tr>
              <td style="height: 5px; background: linear-gradient(90deg, #7f1d1d 0%, #f59e0b 50%, #7f1d1d 100%); font-size: 0; line-height: 0;">&nbsp;</td>
            </tr>

            <!-- Crimson Hero Header -->
            <tr>
              <td align="center" style="background: linear-gradient(135deg, #5c0b16 0%, #8f1120 55%, #b91c1c 100%); padding: 24px 16px 22px; text-align: center; color: #ffffff;">
                <!-- Emblem Circle (Table-centered 100% dead-center on iOS/Android Gmail) -->
                <table role="presentation" cellpadding="0" cellspacing="0" align="center" width="66" height="66" style="margin: 0 auto 12px; width: 66px; height: 66px; background-color: #ffffff; border-radius: 50%; box-shadow: 0 4px 14px rgba(0,0,0,0.22);">
                  <tr>
                    <td align="center" valign="middle" width="66" height="66" style="text-align: center; vertical-align: middle; padding: 0;">
                      <img src="${APP_URL}/logo.png" alt="มกส." width="52" height="52" style="display: block; width: 52px; height: 52px; margin: 0 auto; border: 0; outline: none;" />
                    </td>
                  </tr>
                </table>

                <!-- Status Pill -->
                <div style="display: inline-block; background-color: ${badgeBg}; border: 1px solid ${badgeBorder}; border-radius: 999px; padding: 4px 14px; margin-bottom: 10px;">
                  <span style="color: #fef3c7; font-size: 12px; font-weight: 700; letter-spacing: 0.2px;">${badgeText}</span>
                </div>

                <h1 style="margin: 0; font-size: 18px; font-weight: 800; line-height: 1.4; color: #ffffff; word-break: break-word;">
                  ${headline}
                </h1>
                <p style="margin: 6px 0 0; font-size: 12px; line-height: 1.5; color: #fecdd3; font-weight: 500;">
                  คณะวิศวกรรมศาสตร์และเทคโนโลยีอุตสาหกรรม<br/>มหาวิทยาลัยกาฬสินธุ์
                </p>
              </td>
            </tr>

            <!-- Main Content -->
            <tr>
              <td style="padding: 20px 16px 20px;">
                <h2 style="margin: 0 0 8px; font-size: 16px; font-weight: 800; color: #111827; line-height: 1.4;">
                  ${greeting}
                </h2>
                <p style="margin: 0 0 18px; font-size: 13.5px; line-height: 1.6; color: #475569;">
                  ${introHtml}
                </p>

                <!-- Crimson-Accented Detail Card -->
                <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background-color: #fff5f5; border: 1px solid #fecaca; border-left: 4px solid #991b1b; border-radius: 14px; margin-bottom: 20px;">
                  <tr>
                    <td style="padding: 10px 14px;">
                      <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-collapse: collapse;">
                        ${rowsHtml}
                      </table>
                    </td>
                  </tr>
                </table>

                <!-- Crimson CTA Button -->
                <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
                  <tr>
                    <td align="center" style="padding: 2px 0 4px;">
                      <a href="${ctaUrl}"
                         style="display: inline-block; background: linear-gradient(135deg, #7f1d1d 0%, #b91c1c 100%); color: #ffffff; text-decoration: none; font-weight: 700; font-size: 14px; padding: 12px 24px; border-radius: 12px; box-shadow: 0 6px 16px rgba(153, 27, 27, 0.25);">
                        ${ctaText} &rarr;
                      </a>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- Brand Footer -->
            <tr>
              <td style="background-color: #fff1f2; padding: 14px 10px; text-align: center; border-top: 1px solid #fecdd3;">
                <p style="margin: 0; font-size: 10.5px; font-weight: 700; color: #881337; white-space: nowrap;">
                  ระบบสารสนเทศบุคลากรและการลางานออนไลน์ (Paperless HR)
                </p>
                <p style="margin: 4px 0 0; font-size: 10px; color: #9f1239; opacity: 0.9; white-space: nowrap;">
                  คณะวิศวกรรมศาสตร์และเทคโนโลยีอุตสาหกรรม มหาวิทยาลัยกาฬสินธุ์
                </p>
                <p style="margin: 3px 0 0; font-size: 10px; color: #9f1239; opacity: 0.8; white-space: nowrap;">
                  อีเมลนี้เป็นการแจ้งเตือนอัตโนมัติ กรุณาอย่าตอบกลับ
                </p>
              </td>
            </tr>

          </table>
        </td>
      </tr>
    </table>
  </body>
  </html>
  `;
}

/**
 * 1. แจ้งเตือนเมื่อมีคำขอลาใหม่ (ส่งถึงหัวหน้าสาขา / ผู้ดูแลระบบ)
 */
async function sendNewLeaveNotification({ to, applicantName, leaveType, startDate, endDate, daysCount, reason }) {
  const subject = `[คำขอลาใหม่] ${applicantName} ยื่นขอ${leaveType}`;
  const html = buildCrimsonEmailTemplate({
    badgeText: "คำขอลาใหม่รอการพิจารณา",
    headline: "มีคำขอลางานใหม่เข้าสู่ระบบ",
    greeting: "เรียน ผู้มีอำนาจอนุมัติ / ผู้ดูแลระบบ",
    introHtml: `บุคลากร <strong style="color: #7f1d1d;">${applicantName}</strong> ได้ยื่นคำขอลาใหม่ในระบบ กรุณาตรวจสอบและพิจารณาอนุมัติตามรายละเอียดด้านล่าง`,
    rows: [
      { label: "ผู้ยื่นขอลา", value: applicantName, bold: true, valueColor: "#111827" },
      { label: "ประเภทการลา", value: leaveType, bold: true, valueColor: "#991b1b" },
      { label: "ช่วงวันที่ลา", value: formatThaiDateRange(startDate, endDate), bold: true },
      { label: "จำนวนวันลา", value: `${Number(daysCount)} วัน`, bold: true, valueColor: "#991b1b" },
      { label: "เหตุผลการลา", value: reason || "-" },
    ],
    ctaText: "เข้าสู่ระบบเพื่อพิจารณาอนุมัติ",
    ctaUrl: `${APP_URL}/leave-approval`,
  });

  return sendMail({ to, subject, html });
}

/**
 * 2. แจ้งเตือนเมื่อคำขอลาได้รับการอนุมัติ (ส่งถึงผู้ยื่นขอลา)
 */
async function sendLeaveApprovedNotification({ to, applicantName, approverName, leaveType, startDate, endDate, daysCount }) {
  const subject = `[อนุมัติแล้ว] คำขอ${leaveType}ของคุณได้รับการอนุมัติเรียบร้อยแล้ว`;
  const html = buildCrimsonEmailTemplate({
    badgeText: "✓ อนุมัติเรียบร้อยแล้ว",
    headline: "คำขอลาได้รับการอนุมัติแล้ว",
    greeting: `เรียน คุณ${applicantName}`,
    introHtml: `คำขอยื่นลาของคุณได้รับการพิจารณาและ <strong style="color: #991b1b;">อนุมัติเรียบร้อยแล้ว</strong> โดย <strong style="color: #111827;">${approverName}</strong>`,
    rows: [
      { label: "ประเภทการลา", value: leaveType, bold: true, valueColor: "#991b1b" },
      { label: "ช่วงวันที่ลา", value: formatThaiDateRange(startDate, endDate), bold: true, valueColor: "#111827" },
      { label: "จำนวนวัน", value: `${Number(daysCount)} วัน`, bold: true, valueColor: "#991b1b" },
      { label: "สถานะคำขอ", value: "อนุมัติเรียบร้อยแล้ว", bold: true, valueColor: "#047857" },
      { label: "ผู้อนุมัติ", value: approverName, bold: true },
    ],
    ctaText: "ดูสถานะและประวัติการลาในระบบ",
    ctaUrl: `${APP_URL}/leave-status`,
  });

  return sendMail({ to, subject, html });
}

/**
 * 3. แจ้งเตือนเมื่อคำขอลาไม่ได้รับการอนุมัติ (ส่งถึงผู้ยื่นขอลา)
 */
async function sendLeaveRejectedNotification({ to, applicantName, approverName, leaveType, startDate, endDate, daysCount, reason }) {
  const subject = `[แจ้งผลคำขอลา] คำขอ${leaveType}ของคุณไม่ได้รับการอนุมัติ`;
  const html = buildCrimsonEmailTemplate({
    badgeText: "✕ แจ้งผลการพิจารณาคำขอลา",
    headline: "คำขอลาไม่ได้รับการอนุมัติ",
    greeting: `เรียน คุณ${applicantName}`,
    introHtml: `คำขอยื่นลาของคุณ <strong style="color: #b91c1c;">ไม่ได้รับการอนุมัติ</strong> โดย <strong style="color: #111827;">${approverName}</strong> รายละเอียดดังนี้`,
    rows: [
      { label: "ประเภทการลา", value: leaveType, bold: true, valueColor: "#991b1b" },
      { label: "ช่วงวันที่ลา", value: formatThaiDateRange(startDate, endDate), bold: true },
      { label: "จำนวนวันลา", value: `${Number(daysCount)} วัน`, bold: true, valueColor: "#991b1b" },
      { label: "สถานะคำขอ", value: "ไม่อนุมัติ", bold: true, valueColor: "#dc2626" },
      { label: "เหตุผลเพิ่มเติม", value: reason || "-", bold: true, valueColor: "#991b1b" },
      { label: "ผู้พิจารณา", value: approverName },
    ],
    ctaText: "ตรวจสอบรายละเอียดในระบบ",
    ctaUrl: `${APP_URL}/leave-status`,
  });

  return sendMail({ to, subject, html });
}

/**
 * 4. แจ้งเตือนผู้ยืนยันลำดับถัดไปในสายการอนุมัติ 6 ขั้นตอน (Sequential Next-Approver Notification)
 */
async function sendNextStepApprovalNotification({
  to,
  nextApproverName,
  nextStepOrder,
  nextStepTitle,
  prevApproverName,
  prevStepTitle,
  applicantName,
  leaveType,
  startDate,
  endDate,
  daysCount,
  approvedCount,
  totalSteps,
}) {
  const subject = `[ถึงคิวยืนยันขั้นที่ ${nextStepOrder}/${totalSteps}] คำขอ${leaveType}ของ ${applicantName}`;
  const html = buildCrimsonEmailTemplate({
    badgeText: `ถึงคิวยืนยันขั้นที่ ${nextStepOrder} / ${totalSteps} (${approvedCount}/${totalSteps} คนแล้ว)`,
    headline: `กรุณายืนยันคำขอลา — ${nextStepTitle}`,
    greeting: `เรียน คุณ${nextApproverName || "ผู้มีอำนาจตรวจสอบและยืนยัน"}`,
    introHtml: `<strong>${prevApproverName}</strong> ได้ยืนยันขั้นตอน <strong>${prevStepTitle}</strong> เรียบร้อยแล้ว ขณะนี้ถึงคิวของคุณในขั้นตอน <strong style="color: #991b1b;">${nextStepTitle}</strong> (ต้องยืนยันครบทั้ง ${totalSteps} คน คำขอลาจึงจะอนุมัติ)`,
    rows: [
      { label: "ผู้ยื่นขอลา", value: applicantName, bold: true, valueColor: "#111827" },
      { label: "ประเภทการลา", value: leaveType, bold: true, valueColor: "#991b1b" },
      { label: "ช่วงวันที่ลา", value: formatThaiDateRange(startDate, endDate), bold: true },
      { label: "จำนวนวันลา", value: `${Number(daysCount)} วัน`, bold: true, valueColor: "#991b1b" },
      { label: "ความคืบหน้า", value: `ยืนยันแล้ว ${approvedCount} / ${totalSteps} ขั้นตอน`, bold: true, valueColor: "#b45309" },
      { label: "ขั้นตอนของคุณ", value: `ลำดับที่ ${nextStepOrder}: ${nextStepTitle}`, bold: true, valueColor: "#7f1d1d" },
    ],
    ctaText: "เข้าสู่ระบบเพื่อกดยืนยัน",
    ctaUrl: `${APP_URL}/leave-approval`,
  });

  return sendMail({ to, subject, html });
}

module.exports = {
  sendMail,
  sendNewLeaveNotification,
  sendLeaveApprovedNotification,
  sendLeaveRejectedNotification,
  sendNextStepApprovalNotification,
};
