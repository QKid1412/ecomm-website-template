import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { EmailDeliveryError, sendEmail } from '../../app/lib/email';

const saved = { ...process.env };
const realFetch = globalThis.fetch;

describe('sendEmail when the provider refuses', () => {
  beforeEach(() => {
    process.env.RESEND_API_KEY = 'test-key';
    process.env.RESEND_FROM_EMAIL = 'Store <hello@example.com>';
  });
  afterEach(() => {
    process.env = { ...saved };
    globalThis.fetch = realFetch;
  });

  it('throws EmailDeliveryError with the reason, without email addresses', async () => {
    globalThis.fetch = (async () =>
      Response.json(
        {
          name: 'validation_error',
          message:
            'You can only send testing emails to your own email address (owner@example.com).',
        },
        { status: 403 }
      )) as typeof fetch;

    const error = await sendEmail({ to: 'customer@example.com', subject: 'Hi', text: 'Hi' }).then(
      () => null,
      (e: unknown) => e
    );
    assert.ok(error instanceof EmailDeliveryError, String(error));
    assert.equal(error.status, 403);
    assert.match(error.message, /only send testing emails/);
    assert.doesNotMatch(error.message, /@example\.com/);
  });

  it('throws EmailDeliveryError when email is not configured on Vercel', async () => {
    delete process.env.RESEND_API_KEY;
    process.env.VERCEL = '1';
    await assert.rejects(
      sendEmail({ to: 'customer@example.com', subject: 'Hi', text: 'Hi' }),
      EmailDeliveryError
    );
  });
});
