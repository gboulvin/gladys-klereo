import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { PoolService } from '../src/pool.js';
import { POOL_STATUS_WIDGET, WIDGETS, refreshWidgets } from '../src/widgets.js';
import { POOL_ID, setup } from './helpers.js';

const widget = WIDGETS[POOL_STATUS_WIDGET];

async function content(ctx) {
  const [device] = await ctx.service.discover();
  const settings = { pool: device.external_id };
  return { device, settings, content: await widget.get(ctx.service, { settings }) };
}

test('the pool_status content is rendered exactly as sent', async () => {
  const { content: c } = await content(setup());
  assert.deepEqual(validateWidgetContent(c), []);
});

test('the live tiles reference features the integration publishes', async () => {
  const ctx = setup();
  const [device] = await ctx.service.discover();
  const ids = new Set(device.features.map((f) => f.external_id));
  const { content: c } = await content(ctx);
  const tiles = c.components.filter((x) => x.device_feature && x.type === 'value');
  assert.equal(tiles.length, 3, 'water, pH and redox');
  for (const tile of tiles) {
    assert.ok(ids.has(tile.device_feature), tile.device_feature);
  }
});

test('the status rows show filtration and the alert count', async () => {
  const ctx = setup();
  ctx.api.details.alerts = [{ code: 1 }];
  const { content: c } = await content(ctx);
  const status = c.components.find((x) => x.type === 'status');
  const alerts = status.items.find((i) => i.value === 1);
  assert.equal(alerts.color, 'warning');
  assert.ok(status.items.some((i) => i.value?.en === 'On' && i.color === 'success'));
});

test('the lighting button drives the lighting output switch', async () => {
  const ctx = setup();
  const { content: c } = await content(ctx);
  const button = c.components.find((x) => x.type === 'button' && x.device_feature);
  assert.equal(button.device_feature, ctx.gladys.externalIds('pool', POOL_ID).feature('out-0'));
  assert.equal(button.value, 1, 'the lights are off: the button turns them on');
});

test('the refresh button action is handled and answers a short toast', async () => {
  const ctx = setup();
  const { content: c, settings } = await content(ctx);
  const button = c.components.find((x) => x.type === 'button' && x.action);
  const toast = await widget.action(ctx.service, {
    actionKey: button.action.key,
    params: button.action.params,
    settings,
  });
  assert.ok(toast.en && toast.en.length <= 200);
  for (const lang of ['fr', 'de', 'es']) {
    assert.ok(toast[lang]);
  }
});

test('an unknown widget action fails, so the user sees the error', async () => {
  const ctx = setup();
  await assert.rejects(
    widget.action(ctx.service, { actionKey: 'nope', params: {} }),
    /Unknown widget action/,
  );
});

test('without credentials the widget asks to configure the integration', async () => {
  const service = new PoolService(createFakeGladys());
  const c = await widget.get(service, { settings: { pool: 'x' } });
  assert.deepEqual(validateWidgetContent(c), []);
  assert.equal(c.components[0].type, 'text');
});

test('refreshWidgets nudges every widget', () => {
  const fresh = createFakeGladys();
  refreshWidgets(fresh);
  assert.deepEqual(fresh.fake.widgetRefreshes, Object.keys(WIDGETS));
});
