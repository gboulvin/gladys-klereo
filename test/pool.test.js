import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { PoolService } from '../src/pool.js';
import { POOL_ID, setup } from './helpers.js';

const feature = (gladys, key) => gladys.externalIds('pool', POOL_ID).feature(key);

test('discover builds one device per pool, keyed on idSystem, accepted by Gladys', async () => {
  const { gladys, service } = setup();
  const devices = await service.discover();
  assert.equal(devices.length, 1);
  assert.equal(devices[0].external_id, gladys.externalIds('pool', POOL_ID).device);
  assert.equal(devices[0].name, 'Ma piscine');
  // Unknown probe types are skipped; every known probe and output is a feature.
  assert.equal(devices[0].features.length, 4 + 4);
  await gladys.publishDiscoveredDevices(devices);
  assert.equal(gladys.fake.discoveredDevices.length, 1);
});

test('every feature carries name, min, max, read_only and has_feedback', async () => {
  const { service } = setup();
  const [device] = await service.discover();
  for (const f of device.features) {
    assert.ok(f.name, `${f.external_id}: name`);
    assert.ok(Number.isFinite(f.min) && Number.isFinite(f.max) && f.min <= f.max, f.external_id);
    assert.equal(typeof f.read_only, 'boolean');
    assert.equal(typeof f.has_feedback, 'boolean');
  }
});

test('probes are read-only, outputs are switches, and the pro-only ones are read-only', async () => {
  const { gladys, service } = setup();
  const [device] = await service.discover();
  const byId = new Map(device.features.map((f) => [f.external_id, f]));
  assert.equal(byId.get(feature(gladys, 'probe-0')).read_only, true);
  assert.equal(byId.get(feature(gladys, 'out-1')).read_only, false);
  assert.equal(byId.get(feature(gladys, 'out-2')).read_only, true);
});

test('discover without credentials fails with a clear message', async () => {
  const { service } = setup({ login: '' });
  assert.equal(service.isConfigured, false);
  await assert.rejects(service.discover(), /not configured/);
});

test('refresh publishes the probes and the outputs, skipping the Klereo sentinels', async () => {
  const { gladys, service } = setup();
  await service.discover();
  await service.refresh(POOL_ID, { force: true });
  const published = new Map(gladys.fake.states.map((s) => [s.device_feature_external_id, s.state]));
  assert.equal(published.get(feature(gladys, 'probe-0')), 27.5);
  assert.equal(published.get(feature(gladys, 'probe-1')), 7.2);
  assert.equal(published.has(feature(gladys, 'probe-3')), false, 'the -1000 sentinel is dropped');
  assert.equal(published.has(feature(gladys, 'probe-4')), false, 'unknown probe type');
  assert.equal(published.get(feature(gladys, 'out-1')), 1, 'auto mode reads the real status');
  assert.equal(published.get(feature(gladys, 'out-0')), 0);
});

test('refresh stays within the cooldown: Klereo is not called twice in a minute', async () => {
  const { api, service, advance } = setup();
  await service.discover();
  const reads = () => api.calls.filter(([name]) => name === 'getPoolDetails').length;
  const before = reads();
  await service.refresh(POOL_ID);
  assert.equal(reads(), before, 'served from the cache');
  advance(61_000);
  await service.refresh(POOL_ID);
  assert.equal(reads(), before + 1);
});

test('poll reads at the configured interval and skips the polls in between', async () => {
  const { gladys, api, service, advance } = setup({ poll_frequency: 600 });
  const [device] = await service.discover();
  const target = { external_id: device.external_id };
  const reads = () => api.calls.filter(([name]) => name === 'getPoolDetails').length;
  const before = reads();
  assert.equal(await service.poll(target), true);
  advance(60_000);
  assert.equal(await service.poll(target), false);
  advance(540_000);
  assert.equal(await service.poll(target), true);
  assert.equal(reads(), before + 2);
  assert.ok(gladys.fake.states.length > 0);
});

test('poll rediscovers the pools after a restart', async () => {
  const { gladys, service } = setup();
  const fresh = new PoolService(gladys, { createApi: () => service.api });
  fresh.configure({ login: 'me', password: 'secret', poll_frequency: 600 });
  assert.equal(await fresh.poll({ external_id: gladys.externalIds('pool', POOL_ID).device }), true);
});

test('a new alert fires alert_raised once; alerts already active at start do not', async () => {
  const { gladys, api, service, advance } = setup();
  await service.discover();
  api.details.alerts = [{ code: 7, index: 2 }];
  await service.refresh(POOL_ID, { force: true });
  assert.equal(gladys.fake.sceneEvents.length, 0, 'first read only records');

  api.details.alerts = [
    { code: 7, index: 2 },
    { code: 12, param: 1 },
  ];
  advance(1);
  await service.refresh(POOL_ID, { force: true });
  assert.equal(gladys.fake.sceneEvents.length, 1);
  const [event] = gladys.fake.sceneEvents;
  assert.equal(event.key, 'alert_raised');
  assert.deepEqual(event.data, {
    device: gladys.externalIds('pool', POOL_ID).device,
    code: '12',
    pool_name: 'Ma piscine',
  });

  await service.refresh(POOL_ID, { force: true });
  assert.equal(gladys.fake.sceneEvents.length, 1, 'the same alert is not replayed');
});

test('setOutput on a plain output goes manual and publishes the new state', async () => {
  const { gladys, api, service } = setup();
  await service.discover();
  await service.setOutput(POOL_ID, 0, true);
  assert.deepEqual(api.calls.at(-1), ['setOutput', POOL_ID, 0, 0, 1]);
  assert.deepEqual(gladys.fake.states.at(-1), {
    device_feature_external_id: feature(gladys, 'out-0'),
    state: 1,
  });
  await service.setOutput(POOL_ID, 0, false);
  assert.deepEqual(api.calls.at(-1), ['setOutput', POOL_ID, 0, 0, 0]);
});

test('heating on is sent as the KlereoTherm auto mode, off as manual off', async () => {
  const { api, service } = setup();
  await service.discover();
  await service.setOutput(POOL_ID, 4, true);
  assert.deepEqual(api.calls.at(-1), ['setOutput', POOL_ID, 4, 1, 2]);
  await service.setOutput(POOL_ID, 4, false);
  assert.deepEqual(api.calls.at(-1), ['setOutput', POOL_ID, 4, 0, 0]);
});

test('the pro-only outputs refuse a command', async () => {
  const { service } = setup();
  await service.discover();
  await assert.rejects(service.setOutput(POOL_ID, 2, true), /cannot be controlled/);
});

test('setValue maps a switch feature back to its output', async () => {
  const { gladys, api, service } = setup();
  const [device] = await service.discover();
  await service.setValue(device, { external_id: feature(gladys, 'out-1') }, 1);
  assert.deepEqual(api.calls.at(-1), ['setOutput', POOL_ID, 1, 0, 1]);
  await assert.rejects(
    service.setValue(device, { external_id: feature(gladys, 'probe-0') }, 1),
    /read-only/,
  );
});

test('an unknown device is refused', async () => {
  const { service } = setup();
  await assert.rejects(service.resolvePool('klereo:nope'), /Unknown pool device/);
});

test('a service never configured does not call Klereo', () => {
  const service = new PoolService(createFakeGladys());
  assert.equal(service.isConfigured, false);
});
