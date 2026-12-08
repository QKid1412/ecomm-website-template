import fs from 'node:fs';

import { emailHtml, fromWithName } from './email-html';

interface Email {
  to: string;
  subject: string;
  text: string;
}

/** The store's name from Settings; empty when it cannot be read (a script, or the database is down). */
async function storeName() {
  try {
    const { getSettings } = await import('@/app/db/queries/settings');
    return (await getSettings()).name;
  } catch {
    return '';
  }
}

/**
 * Transactional email through Resend (RESEND_API_KEY, RESEND_FROM_EMAIL), sent as text and HTML
 * under the store's name. Without a key, outside Vercel production, messages go to
 * EMAIL_OUTBOX_FILE (one JSON line each, for tests) or the terminal.
 */
export async function sendEmail(email: Email) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  const name = await storeName();
  const text = name ? `${email.text}\n\n— ${name}` : email.text;
  const html = emailHtml(email.text, name);

  if (!key || !from) {
    if (process.env.VERCEL_ENV === 'production') throw new Error('Email is not configured');
    const outbox = process.env.EMAIL_OUTBOX_FILE;
    if (outbox) {
      fs.appendFileSync(outbox, `${JSON.stringify({ ...email, text, html, at: Date.now() })}\n`);
    } else console.info(`[email] to ${email.to}: ${email.subject}\n${text}`);
    return;
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: fromWithName(from, name),
      to: email.to,
      subject: email.subject,
      text,
      html,
    }),
  });
  if (!response.ok) throw new Error(`Email failed (${response.status})`);
}
