import fs from 'node:fs';

interface Email {
  to: string;
  subject: string;
  text: string;
}

/**
 * Transactional email through Resend (RESEND_API_KEY, RESEND_FROM_EMAIL). Without a key, outside Vercel
 * production, messages go to EMAIL_OUTBOX_FILE (one JSON line each, for tests) or the terminal.
 */
export async function sendEmail(email: Email) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;

  if (!key || !from) {
    if (process.env.VERCEL_ENV === 'production') throw new Error('Email is not configured');
    const outbox = process.env.EMAIL_OUTBOX_FILE;
    if (outbox) fs.appendFileSync(outbox, `${JSON.stringify({ ...email, at: Date.now() })}\n`);
    else console.info(`[email] to ${email.to}: ${email.subject}\n${email.text}`);
    return;
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: email.to, subject: email.subject, text: email.text }),
  });
  if (!response.ok) throw new Error(`Email failed (${response.status})`);
}
