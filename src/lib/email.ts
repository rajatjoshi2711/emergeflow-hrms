/**
 * Email copies of in-app notifications, sent through Resend's HTTP API.
 * Turned off (quietly) when RESEND_API_KEY is not set.
 */

const RESEND_BATCH_URL = "https://api.resend.com/emails/batch";
const BATCH_LIMIT = 100; // Resend accepts at most 100 emails per batch call.

export type DetailRow = { label: string; value: string };
export type NotificationEmail = {
  to: string;
  name: string;
  title: string;
  body: string;
  link: string;
  /** Optional facts shown as a two-column table under the body. */
  details?: DetailRow[];
};

/** A 24px gap. Desktop Outlook ignores margins on tables, so the space has to be a row of its own. */
const SPACER = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td height="24" style="height:24px;font-size:0;line-height:24px;mso-line-height-rule:exactly;">&nbsp;</td></tr></table>`;

function renderDetails(rows: DetailRow[] | undefined): string {
  if (!rows || rows.length === 0) return "";
  const cells = rows
    .map(
      (row, i) => `<tr>
            <td style="padding:5px 12px;font-size:13px;line-height:18px;mso-line-height-rule:exactly;font-weight:600;color:#44546a;background:#f4f6f8;border-top:${i ? "1px solid #d2dae3" : "0"};width:46%;vertical-align:top;">${escapeHtml(row.label)}</td>
            <td style="padding:5px 12px;font-size:14px;line-height:18px;mso-line-height-rule:exactly;color:#111928;border-top:${i ? "1px solid #d2dae3" : "0"};vertical-align:top;">${escapeHtml(row.value)}</td>
          </tr>`
    )
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #d2dae3;border-radius:10px;border-collapse:separate;overflow:hidden;">${cells}</table>${SPACER}`;
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function appUrl(path: string): string {
  const base = (process.env.APP_URL ?? "").replace(/\/+$/, "");
  return base ? `${base}${path}` : path;
}

/**
 * A "bulletproof" button. Desktop Outlook renders email with Word, which ignores padding
 * and rounded corners on links, so it gets a VML rounded rectangle instead. Every other
 * client uses the table cell, whose padding and background all clients respect.
 */
function renderButton(url: string, label: string): string {
  return `<!--[if mso]>
          <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${url}" style="height:42px;v-text-anchor:middle;width:160px;" arcsize="24%" stroke="f" fillcolor="#0d519b">
            <w:anchorlock/>
            <center style="color:#ffffff;font-family:Segoe UI,Arial,sans-serif;font-size:14px;font-weight:600;">${label}</center>
          </v:roundrect>
          <![endif]-->
          <!--[if !mso]><!-->
          <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:separate;">
            <tr><td align="center" bgcolor="#0d519b" style="background:#0d519b;border-radius:10px;">
              <a href="${url}" style="display:inline-block;padding:11px 22px;font-family:Manrope,Segoe UI,Arial,sans-serif;font-size:14px;font-weight:600;line-height:20px;color:#ffffff;text-decoration:none;border-radius:10px;">${label}</a>
            </td></tr>
          </table>
          <!--<![endif]-->`;
}

/** A plain, EmergeFlow-styled email. Inline styles only, as email clients require. */
function renderHtml(email: NotificationEmail): string {
  const url = escapeHtml(appUrl(email.link));
  return `<!DOCTYPE html>
<html xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office"><body style="margin:0;padding:0;background:#f4f6f8;font-family:Manrope,Segoe UI,Arial,sans-serif;color:#111928;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6f8;padding:32px 16px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border:1px solid #d2dae3;border-radius:14px;overflow:hidden;">
        <tr><td style="height:4px;background:linear-gradient(135deg,#0d519b 0%,#2a78c2 55%,#78b833 100%);background-color:#0d519b;"></td></tr>
        <tr><td style="padding:28px 28px 8px;">
          <p style="margin:0 0 16px;font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#0d519b;">EmergeFlow HRMS</p>
          <p style="margin:0 0 6px;font-size:14px;color:#44546a;">Hi ${escapeHtml(email.name.split(" ")[0])},</p>
          <h1 style="margin:0 0 10px;font-size:20px;line-height:1.3;font-weight:700;color:#111928;">${escapeHtml(email.title)}</h1>
          <p style="margin:0 0 24px;font-size:15px;line-height:1.55;color:#2f3d52;">${escapeHtml(email.body)}</p>
          ${renderDetails(email.details)}
          ${renderButton(url, "Open in HRMS")}
        </td></tr>
        <tr><td style="padding:24px 28px 28px;font-size:12px;line-height:1.5;color:#8896a8;">
          You get this email because it also appeared in your HRMS notifications.
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}

function renderText(email: NotificationEmail): string {
  const details = (email.details ?? []).map((row) => `${row.label}: ${row.value}`).join("\n");
  return `Hi ${email.name.split(" ")[0]},\n\n${email.title}\n\n${email.body}\n\n${details ? `${details}\n\n` : ""}Open in HRMS: ${appUrl(email.link)}\n`;
}

/** Sends the emails in batches. Never throws: a failed email must not fail the action behind it. */
export async function sendNotificationEmails(emails: NotificationEmail[]): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey || emails.length === 0) return;
  const from = process.env.EMAIL_FROM || "EmergeFlow HRMS <onboarding@resend.dev>";

  for (let i = 0; i < emails.length; i += BATCH_LIMIT) {
    const batch = emails.slice(i, i + BATCH_LIMIT).map((email) => ({
      from,
      to: [email.to],
      subject: email.title,
      html: renderHtml(email),
      text: renderText(email),
    }));
    try {
      const response = await fetch(RESEND_BATCH_URL, {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify(batch),
      });
      if (!response.ok) {
        console.error("Resend rejected notification emails", response.status, await response.text().catch(() => ""));
      }
    } catch (error) {
      console.error("Could not reach Resend", error);
    }
  }
}
