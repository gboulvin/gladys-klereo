import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig, DEFAULT_CONFIG, MIN_POLL_SECONDS } from '../src/config.js';

test('normalizeConfig returns the defaults and empty credentials with no argument', () => {
  assert.deepEqual(normalizeConfig(), { ...DEFAULT_CONFIG, login: '', password: '' });
});

test('normalizeConfig trims the login and keeps the password untouched', () => {
  const config = normalizeConfig({ login: '  me@example.com ', password: ' p ' });
  assert.equal(config.login, 'me@example.com');
  assert.equal(config.password, ' p ');
});

test('the refresh interval never goes under what Klereo tolerates', () => {
  assert.equal(normalizeConfig({ poll_frequency: 30 }).poll_frequency, MIN_POLL_SECONDS);
  assert.equal(normalizeConfig({ poll_frequency: '1200' }).poll_frequency, 1200);
  assert.equal(normalizeConfig({ poll_frequency: 99999 }).poll_frequency, 3600);
  assert.equal(normalizeConfig({ poll_frequency: 'abc' }).poll_frequency, MIN_POLL_SECONDS);
});
