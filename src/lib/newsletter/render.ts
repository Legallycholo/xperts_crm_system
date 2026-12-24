/**
 * Turns what the owner types into an email. No server-only code here: the editor uses the same function for its live preview.
 *
 * Format: "# Heading", "## Smaller heading", "- list item", **bold**, [text](https://link) and, alone on a line,
 * [button: Book now](https://link). Everything else is plain text; HTML is shown as typed, never run.
 */
export const BUSINESS = { name: "Pressure Washing Xperts", address: "2193 Gateway Trl, Ellenwood, GA 30294", phone: "(800) 451-7213" };
/** Resend swaps this for each reader's own link when it sends a broadcast. */
export const UNSUBSCRIBE = "{{{RESEND_UNSUBSCRIBE_URL}}}";

const LOGO = "https://xpertscrmsystem.vercel.app/brand/pwx-logo.png";
const FONT = "font-family:Arial,Helvetica,sans-serif;";
const LINK = "color:#1d4ed8;text-decoration:underline;";

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
/** Double braces are Resend's placeholders. Typed by hand they would break the send, so they become single ones. */
export const plainBraces = (s: string) => s.replace(/\{{2,}/g, "{").replace(/\}{2,}/g, "}");
const safeUrl = (url: string) => (/^(https?:\/\/|mailto:|tel:)[^\s"<>]+$/i.test(url) ? url : null);

const INLINE = /\*\*([^*\n]+)\*\*|\[([^\]\n]+)\]\(([^()\s]+)\)/g;

function inline(s: string, asHtml: boolean): string {
  let out = "";
  let from = 0;
  const plain = (t: string) => (asHtml ? escapeHtml(t) : t);
  for (const m of s.matchAll(INLINE)) {
    out += plain(s.slice(from, m.index));
    from = m.index + m[0].length;
    const url = m[3] ? safeUrl(m[3]) : null;
    if (m[1]) out += asHtml ? `<strong>${escapeHtml(m[1])}</strong>` : m[1];
    else if (!url) out += plain(m[0]);
    else out += asHtml ? `<a href="${escapeHtml(url)}" style="${LINK}">${escapeHtml(m[2])}</a>` : `${m[2]} (${url})`;
  }
  return out + plain(s.slice(from));
}

export function renderBody(source: string): { html: string; text: string } {
  const html: string[] = [];
  const text: string[] = [];
  let para: string[] = [];
  let list: string[] = [];
  const flush = () => {
    if (para.length) {
      html.push(`<p style="margin:0 0 18px 0;${FONT}font-size:16px;line-height:25px;color:#1f2937;">${para.map((l) => inline(l, true)).join("<br>")}</p>`);
      text.push(para.map((l) => inline(l, false)).join("\n"));
      para = [];
    }
    if (list.length) {
      html.push(`<ul style="margin:0 0 18px 0;padding:0 0 0 22px;${FONT}font-size:16px;line-height:25px;color:#1f2937;">${list.map((l) => `<li style="margin:0 0 6px 0;">${inline(l, true)}</li>`).join("")}</ul>`);
      text.push(list.map((l) => `- ${inline(l, false)}`).join("\n"));
      list = [];
    }
  };
  for (const raw of plainBraces(source).replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trim();
    const heading = /^(#{1,2})\s+(.+)$/.exec(line);
    const item = /^[-*]\s+(.+)$/.exec(line);
    const button = /^\[button:\s*([^\]]+)\]\(([^()\s]+)\)$/i.exec(line);
    const url = button ? safeUrl(button[2]) : null;
    if (!line) flush();
    else if (heading) {
      flush();
      const big = heading[1].length === 1;
      html.push(`<${big ? "h1" : "h2"} style="margin:0 0 14px 0;${FONT}font-size:${big ? 26 : 20}px;line-height:${big ? 33 : 27}px;font-weight:700;color:#0f172a;">${inline(heading[2], true)}</${big ? "h1" : "h2"}>`);
      text.push(inline(heading[2], false).toUpperCase());
    } else if (button && url) {
      flush();
      html.push(buttonHtml(button[1].trim(), url));
      text.push(`${button[1].trim()}: ${url}`);
    } else if (item) {
      if (para.length) flush();
      list.push(item[1]);
    } else {
      if (list.length) flush();
      para.push(line);
    }
  }
  flush();
  return { html: html.join("\n"), text: text.join("\n\n") };
}

export const buttonHtml = (label: string, url: string) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px 0;"><tr><td bgcolor="#1d4ed8" style="border-radius:8px;background-color:#1d4ed8;"><a href="${escapeHtml(url)}" style="display:inline-block;padding:13px 28px;${FONT}font-size:16px;line-height:20px;font-weight:600;color:#ffffff;text-decoration:none;">${escapeHtml(label)}</a></td></tr></table>`;

/** The frame around every newsletter email: hidden preview line, logo, white card, footer. `inner` and `footer` are already safe HTML. */
export function emailFrame({ title, preview, inner, footer }: { title: string; preview: string; inner: string; footer: string }): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f5f7;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f4f5f7;">
  <tr>
    <td align="center" style="padding:28px 12px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background-color:#ffffff;border:1px solid #e3e6ea;border-radius:12px;">
        <tr><td align="center" style="padding:28px 28px 20px 28px;"><img src="${LOGO}" width="140" alt="${BUSINESS.name}" style="display:block;width:140px;max-width:140px;height:auto;border:0;"></td></tr>
        <tr><td style="padding:4px 28px 14px 28px;">
${inner}
        </td></tr>
      </table>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;">
        <tr><td align="center" style="padding:18px 28px 0 28px;${FONT}font-size:13px;line-height:20px;color:#5f6368;">${footer}</td></tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`;
}

export type Issue = { subject: string; preview: string; body: string };

/** A full newsletter. The postal address and the unsubscribe link are always there: US law asks for both. */
export function renderIssue(issue: Issue, unsubscribeUrl = UNSUBSCRIBE): { subject: string; html: string; text: string } {
  const subject = plainBraces(issue.subject).trim();
  const body = renderBody(issue.body);
  return {
    subject,
    html: emailFrame({
      title: subject,
      preview: plainBraces(issue.preview).trim(),
      inner: body.html,
      footer: `${BUSINESS.name}<br>${BUSINESS.address}<br>${BUSINESS.phone}<br><br>You get this because you signed up on our website.<br><a href="${unsubscribeUrl}" style="color:#5f6368;text-decoration:underline;">Unsubscribe</a>`,
    }),
    text: `${body.text}\n\n--\n${BUSINESS.name}\n${BUSINESS.address}\n${BUSINESS.phone}\n\nYou get this because you signed up on our website.\nUnsubscribe: ${unsubscribeUrl}`,
  };
}

const P = `margin:0 0 18px 0;${FONT}font-size:16px;line-height:25px;color:#1f2937;`;

/** "Please confirm": the only email a person gets before they are on the list. */
export function confirmEmail(link: string) {
  const subject = "Confirm your email for our newsletter";
  return {
    subject,
    html: emailFrame({
      title: subject,
      preview: "One click and you are on the list.",
      inner: `<h1 style="margin:0 0 14px 0;${FONT}font-size:24px;line-height:31px;font-weight:700;color:#0f172a;">Confirm your email</h1>
<p style="${P}">Someone, hopefully you, asked for the ${BUSINESS.name} newsletter at this address. Confirm it and you are on the list.</p>
${buttonHtml("Confirm my email", link)}
<p style="margin:0 0 14px 0;${FONT}font-size:13px;line-height:20px;color:#5f6368;">The link works for 7 days. If this was not you, ignore this email and you will not hear from us again.</p>
<p style="margin:0 0 14px 0;${FONT}font-size:13px;line-height:20px;color:#5f6368;word-break:break-all;">Button not working? Open this link: <a href="${escapeHtml(link)}" style="${LINK}">${escapeHtml(link)}</a></p>`,
      footer: `${BUSINESS.name}<br>${BUSINESS.address}`,
    }),
    text: `Confirm your email\n\nSomeone, hopefully you, asked for the ${BUSINESS.name} newsletter at this address. Open this link to confirm it:\n\n${link}\n\nThe link works for 7 days. If this was not you, ignore this email and you will not hear from us again.\n\n${BUSINESS.name}\n${BUSINESS.address}`,
  };
}

/** For someone who signs up twice, so the website can give everybody the same answer and still leave nobody waiting. */
export function alreadyOnListEmail() {
  const subject = "You are already on our newsletter list";
  const line = "Good news: this address is already confirmed, so there is nothing left to do. Our next newsletter will come to you.";
  return {
    subject,
    html: emailFrame({ title: subject, preview: "Nothing left to do.", inner: `<h1 style="margin:0 0 14px 0;${FONT}font-size:24px;line-height:31px;font-weight:700;color:#0f172a;">You are already on the list</h1>\n<p style="${P}">${line}</p>`, footer: `${BUSINESS.name}<br>${BUSINESS.address}` }),
    text: `You are already on the list\n\n${line}\n\n${BUSINESS.name}\n${BUSINESS.address}`,
  };
}
