import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { clientIp, isTrustProxy } from '../../app/lib/client-ip';
import { checkEnv } from '../../app/lib/env-check';

const headers = (forwarded?: string, realIp?: string) =>
  new Headers({
    ...(forwarded !== undefined ? { 'x-forwarded-for': forwarded } : {}),
    ...(realIp ? { 'x-real-ip': realIp } : {}),
  });

describe('client IP for rate limits', () => {
  it('uses the first forwarded address by default (Vercel overwrites the header)', () => {
    assert.equal(clientIp(headers('203.0.113.7, 10.0.0.1'), undefined), '203.0.113.7');
    assert.equal(clientIp(headers(undefined, '198.51.100.2'), undefined), '198.51.100.2');
    assert.equal(clientIp(headers(), undefined), 'unknown');
  });

  it('behind your own proxies, ignores what the client could have forged', () => {
    // The client sent "1.2.3.4"; one proxy appended the address it saw.
    const forged = headers('1.2.3.4, 203.0.113.7');
    assert.equal(clientIp(forged, '1'), '203.0.113.7');
    // Two proxies: the real client is second from the right.
    assert.equal(clientIp(headers('1.2.3.4, 203.0.113.7, 10.0.0.2'), '2'), '203.0.113.7');
    // More hops than entries: the leftmost is all there is.
    assert.equal(clientIp(headers('203.0.113.7'), '3'), '203.0.113.7');
  });

  it('accepts TRUST_PROXY as a small whole number only', () => {
    for (const ok of ['1', '2', '10']) assert.ok(isTrustProxy(ok), ok);
    for (const bad of ['0', 'true', '-1', '11', '1.5', '']) assert.equal(isTrustProxy(bad), false);
    assert.ok(
      checkEnv({ TRUST_PROXY: 'yes' }).errors.some((problem) => problem.name === 'TRUST_PROXY')
    );
  });
});
