import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { KlereoApi, KlereoApiError, KlereoAuthError, hashPassword } from '../src/klereo/api.js';

const json = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  text: async () => JSON.stringify(body),
});

function client(routes) {
  const calls = [];
  const fetch = async (url, init) => {
    const endpoint = url.split('/').pop();
    calls.push({ endpoint, init, form: new URLSearchParams(init.body ?? '') });
    const route = routes[endpoint];
    const next = Array.isArray(route) ? route.shift() : route;
    return typeof next === 'function' ? next(calls.at(-1)) : next;
  };
  const api = new KlereoApi({ login: 'me', password: 'secret' }, { fetch, pollIntervalMs: 0 });
  return { api, calls };
}

test('the password is sent as a SHA-1 hex digest, never in clear', async () => {
  assert.equal(hashPassword('secret'), createHash('sha1').update('secret').digest('hex'));
  const { api, calls } = client({
    'GetJWT.php': json({ jwt: 'T' }),
    'GetIndex.php': json({ response: [] }),
  });
  await api.getPools();
  const login = calls[0].form;
  assert.equal(login.get('login'), 'me');
  assert.equal(login.get('password'), hashPassword('secret'));
  assert.equal(calls[1].init.headers.Authorization, 'Bearer T');
});

test('a refused login is an auth error that carries Klereo detail', async () => {
  const { api } = client({
    'GetJWT.php': json({ status: 'error', detail: 'Identification incorrecte' }),
  });
  await assert.rejects(api.getPools(), (err) => {
    assert.ok(err instanceof KlereoAuthError);
    assert.match(err.message, /Identification incorrecte/);
    return true;
  });
});

test('getPools reads the list from the response', async () => {
  const { api } = client({
    'GetJWT.php': json({ jwt: 'T' }),
    'GetIndex.php': json({ response: [{ idSystem: 1, poolNickname: 'A' }] }),
  });
  assert.deepEqual(await api.getPools(), [{ idSystem: 1, poolNickname: 'A' }]);
});

test('an expired token (401) triggers one new login and a retry', async () => {
  const { api, calls } = client({
    'GetJWT.php': [json({ jwt: 'OLD' }), json({ jwt: 'NEW' })],
    'GetIndex.php': [json({}, 401), json({ response: [] })],
  });
  assert.deepEqual(await api.getPools(), []);
  assert.equal(calls.filter((c) => c.endpoint === 'GetJWT.php').length, 2);
});

test('an error inside an HTTP 200 is raised', async () => {
  const { api } = client({
    'GetJWT.php': json({ jwt: 'T' }),
    'GetPoolDetails.php': json({ status: 'error', detail: 'Pool inconnue' }),
  });
  await assert.rejects(api.getPoolDetails('1'), /Pool inconnue/);
});

test('getPoolDetails returns the response object', async () => {
  const { api, calls } = client({
    'GetJWT.php': json({ jwt: 'T' }),
    'GetPoolDetails.php': json({ response: { probes: [], outs: [] } }),
  });
  assert.deepEqual(await api.getPoolDetails('9'), { probes: [], outs: [] });
  assert.equal(calls[1].form.get('poolID'), '9');
});

test('setOutput waits for the command to be confirmed', async () => {
  const { api, calls } = client({
    'GetJWT.php': json({ jwt: 'T' }),
    'SetOut.php': json({ response: [{ cmdID: 55 }] }),
    'CommandStatus.php': [
      json({ response: { cmdID: 55, status: 0 } }),
      json({ response: { cmdID: 55, status: 1 } }),
      json({ response: { cmdID: 55, status: 9 } }),
    ],
  });
  assert.equal(await api.setOutput('1', 0, 0, 1), true);
  const set = calls.find((c) => c.endpoint === 'SetOut.php').form;
  assert.deepEqual(
    [
      set.get('poolID'),
      set.get('outIdx'),
      set.get('newMode'),
      set.get('newState'),
      set.get('comMode'),
    ],
    ['1', '0', '0', '1', '1'],
  );
});

test('setOutput throws when Klereo rejects the command, and when it never confirms', async () => {
  const rejected = client({
    'GetJWT.php': json({ jwt: 'T' }),
    'SetOut.php': json({ response: { cmdID: 1 } }),
    'CommandStatus.php': json({ response: { cmdID: 1, status: 13 } }),
  });
  await assert.rejects(rejected.api.setOutput('1', 0, 0, 1), /rejected the command \(status 13\)/);

  const pending = client({
    'GetJWT.php': json({ jwt: 'T' }),
    'SetOut.php': json({ response: { cmdID: 1 } }),
    'CommandStatus.php': json({ response: { cmdID: 1, status: 1 } }),
  });
  await assert.rejects(pending.api.setOutput('1', 0, 0, 1), /did not confirm/);
});

test('network failures and non JSON answers are API errors', async () => {
  const down = new KlereoApi(
    { login: 'a', password: 'b' },
    {
      fetch: async () => {
        throw new Error('ECONNRESET');
      },
    },
  );
  await assert.rejects(down.getPools(), KlereoApiError);
  const html = new KlereoApi(
    { login: 'a', password: 'b' },
    { fetch: async () => ({ ok: true, status: 200, text: async () => '<html>' }) },
  );
  await assert.rejects(html.getPools(), /not JSON/);
});
