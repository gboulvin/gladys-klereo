import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { SCENE_ACTIONS } from '../src/scenes.js';
import { POOL_ID, setup } from './helpers.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const declaration = (key) => manifest.scene_actions.find((a) => a.key === key);
const keysOf = (list) => (list ?? []).map((e) => e.key);

async function prepared() {
  const ctx = setup();
  const [device] = await ctx.service.discover();
  return { ...ctx, device: device.external_id };
}

test('set_output switches the chosen output and returns the declared outputs', async () => {
  const { service, api, device } = await prepared();
  const outputs = await SCENE_ACTIONS.set_output(service, {
    fields: { device, output: '0', state: 'on' },
  });
  assert.deepEqual(outputs, { applied: true });
  assert.deepEqual(api.calls.at(-1), ['setOutput', POOL_ID, 0, 0, 1]);
  for (const key of Object.keys(outputs)) {
    assert.ok(keysOf(declaration('set_output').outputs).includes(key));
  }
});

test('set_output state "off" switches off', async () => {
  const { service, api, device } = await prepared();
  await SCENE_ACTIONS.set_output(service, { fields: { device, output: '1', state: 'off' } });
  assert.deepEqual(api.calls.at(-1), ['setOutput', POOL_ID, 1, 0, 0]);
});

test('set_output fails (this action only) when Klereo refuses the output', async () => {
  const { service, device } = await prepared();
  await assert.rejects(
    SCENE_ACTIONS.set_output(service, { fields: { device, output: '2', state: 'on' } }),
    /cannot be controlled/,
  );
});

test('every output option of set_output is a real Klereo output index', () => {
  const field = declaration('set_output').fields.find((f) => f.key === 'output');
  const values = field.options.map((o) => Number(o.value));
  assert.equal(new Set(values).size, values.length);
  for (const value of values) {
    assert.ok(Number.isInteger(value) && value >= 0 && value <= 15);
  }
});

test('refresh_pool reads the pool and returns the declared outputs', async () => {
  const { service, gladys, device } = await prepared();
  const outputs = await SCENE_ACTIONS.refresh_pool(service, { fields: { device } });
  assert.deepEqual(outputs, { probes: 5 });
  assert.ok(keysOf(declaration('refresh_pool').outputs).includes('probes'));
  assert.ok(gladys);
});
