/**
 * The HTML version of a transactional email, made from its plain text: paragraphs, line breaks
 * and links, under the store's name. Everything is escaped; the plain text stays the source of
 * truth, so both versions always say the same thing. Pure, for tests.
 */

const URL_PATTERN = /https?:\/\/[^\s<>"']+/g;

export function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const LINK = 'color:#1f2937;text-decoration:underline;word-break:break-all';
const BUTTON =
  'display:inline-block;padding:12px 22px;border-radius:6px;background:#1f2937;color:#ffffff;text-decoration:none;font-weight:600';

/** Text with its links made clickable (each piece escaped separately). */
function inline(text: string) {
  let html = '';
  let last = 0;
  for (const match of text.matchAll(URL_PATTERN)) {
    const url = match[0].replace(/[.,;:!?)]+$/, '');
    html += escapeHtml(text.slice(last, match.index));
    html += `<a href="${escapeHtml(url)}" style="${LINK}">${escapeHtml(url)}</a>`;
    last = (match.index ?? 0) + url.length;
  }
  return (html + escapeHtml(text.slice(last))).replace(/\n/g, '<br>');
}

/** The button label for a link standing on its own line. */
function buttonLabel(url: string) {
  if (/\/auth\/reset\?/.test(url)) return 'Choose a new password';
  if (/\/auth\/verify\?/.test(url)) return 'Confirm your email';
  if (/\/admin\/orders\//.test(url)) return 'Open in the studio';
  if (/\/orders\//.test(url)) return 'View your order';
  if (/\/products\//.test(url)) return 'View the product';
  return 'Open';
}

export function emailHtml(text: string, storeName: string) {
  const paragraphs = text
    .trim()
    .split(/\n{2,}/)
    .map((paragraph) => {
      const alone = paragraph.trim();
      if (/^https?:\/\/\S+$/.test(alone)) {
        return `<p style="margin:24px 0"><a href="${escapeHtml(alone)}" style="${BUTTON}">${escapeHtml(buttonLabel(alone))}</a></p>
<p style="margin:0 0 16px;font-size:12px;color:#6b7280">Or open this link: ${inline(alone)}</p>`;
      }
      return `<p style="margin:0 0 16px">${inline(paragraph)}</p>`;
    })
    .join('\n');
  const name = escapeHtml(storeName);
  return `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;padding:0;background:#f5f5f4">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f4"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:8px">
${name ? `<tr><td style="padding:28px 32px 0;font:600 18px/1.3 Georgia,serif;color:#111827">${name}</td></tr>` : ''}
<tr><td style="padding:24px 32px 12px;font:15px/1.6 -apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#1f2937">
${paragraphs}
</td></tr>
</table>
</td></tr></table>
</body></html>`;
}

/** The sender with the store's name, unless RESEND_FROM_EMAIL already names one. */
export function fromWithName(from: string, storeName: string) {
  if (from.includes('<')) return from;
  const name = storeName.replace(/["<>\\\r\n]/g, '').trim();
  return name ? `"${name}" <${from}>` : from;
}
