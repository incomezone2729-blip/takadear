import test from 'node:test';
import assert from 'node:assert/strict';
import { extractClientIp, normalizeIpCandidate } from './httpHelpers';

test('normalizeIpCandidate normalizes IPv4, IPv6-mapped IPv4, port suffixes, and comma chains', () => {
  assert.equal(normalizeIpCandidate('103.120.45.18'), '103.120.45.18');
  assert.equal(normalizeIpCandidate('::ffff:103.120.45.18'), '103.120.45.18');
  assert.equal(normalizeIpCandidate('103.120.45.18:54321'), '103.120.45.18');
  assert.equal(normalizeIpCandidate('103.120.45.18, 10.0.0.1, 172.16.0.2'), '103.120.45.18');
  assert.equal(normalizeIpCandidate('[2001:db8::1]:443'), '2001:db8::1');
  assert.equal(normalizeIpCandidate('bad ip <script>'), null);
  assert.equal(normalizeIpCandidate(''), null);
  assert.equal(normalizeIpCandidate(undefined), null);
});

test('extractClientIp prioritizes trusted proxy headers and falls back safely', () => {
  assert.equal(
    extractClientIp(
      {
        'cf-connecting-ip': '203.112.194.12',
        'x-forwarded-for': '198.51.100.1, 10.0.0.2',
      },
      '::ffff:127.0.0.1'
    ),
    '203.112.194.12'
  );

  assert.equal(
    extractClientIp(
      {
        'x-forwarded-for': '::ffff:118.179.22.5, 172.31.0.1',
      },
      '127.0.0.1'
    ),
    '118.179.22.5'
  );

  assert.equal(extractClientIp({}, '::ffff:45.114.88.9'), '45.114.88.9');
  assert.equal(extractClientIp({}, undefined), 'unknown');
});
