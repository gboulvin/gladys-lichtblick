import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { normalizeConfig } from '../src/config.js';
import { FEATURE, TRIGGERS, resetState, contractDevice } from '../src/devices/contract.js';
import { buildDiscoveredDevices, createPoller } from '../src/devices/index.js';
import { parseDay } from '../src/lichtblick.js';
import { SCENE_ACTIONS } from '../src/scenes.js';
import { PRICES_WIDGET, WIDGETS } from '../src/widgets.js';

const config = normalizeConfig({ email: 'a@b.de', password: 'pw', cheap_threshold: 0.25 });
const CONTRACT = { id: 42, name: 'ÖkoStrom Dynamic', city: null, postCode: null };

const day = (...cents) =>
  parseDay({
    energyPriceCurvesResponse: {
      energyPricesInCents: cents.map((value, i) => ({
        time: new Date(Date.UTC(2026, 11, 17, 12, i * 15)).toISOString(),
        valueInCents: value,
      })),
    },
  });

// The "current" slot is the one starting at 12:00 UTC.
function useApi(script) {
  let step = 0;
  resetState(() => ({
    listContracts: async () => [CONTRACT],
    fetchPrices: async () => {
      const { today, tomorrow } = script[Math.min(step, script.length - 1)];
      step += 1;
      const slots = [...today.slots, ...tomorrow.slots];
      return {
        today,
        tomorrow,
        current: slots[0] ?? null,
        next: slots[1] ?? null,
      };
    },
  }));
}

beforeEach(() => resetState());

test('discovery publishes one device per electricity contract, with complete features', async () => {
  useApi([]);
  const gladys = createFakeGladys();
  const devices = await buildDiscoveredDevices(gladys, config);
  assert.equal(devices.length, 1);
  assert.equal(devices[0].external_id, gladys.externalIds('contract', '42').device);
  for (const feature of devices[0].features) {
    for (const key of ['name', 'min', 'max', 'read_only', 'has_feedback']) {
      assert.notEqual(feature[key], undefined, `${feature.external_id} lacks ${key}`);
    }
  }
  assert.deepEqual(await buildDiscoveredDevices(gladys, normalizeConfig()), []);
});

test('a poll publishes the prices and fires nothing on the first read', async () => {
  useApi([{ today: day(20, 30), tomorrow: day() }]);
  const gladys = createFakeGladys();
  const [device] = await buildDiscoveredDevices(gladys, config);
  await createPoller()(gladys, device, config);
  const ids = gladys.externalIds('contract', '42');
  const states = gladys.fake.states ?? [];
  assert.ok(JSON.stringify(states).includes(ids.feature(FEATURE.CURRENT)));
  assert.equal(gladys.fake.sceneEvents.length, 0);
});

test('the triggers fire on a change only', async () => {
  useApi([
    { today: day(40, 40), tomorrow: day() },
    { today: day(10, 40), tomorrow: day(10, 20) },
    { today: day(10, 40), tomorrow: day(10, 20) },
  ]);
  const gladys = createFakeGladys();
  for (let i = 0; i < 3; i += 1) {
    await contractDevice.onPoll(gladys, config, {
      external_id: gladys.externalIds('contract', '42').device,
    });
  }
  const keys = gladys.fake.sceneEvents.map((e) => e.key ?? e.trigger ?? e[0]);
  assert.equal(keys.length, 2, JSON.stringify(gladys.fake.sceneEvents));
  assert.ok(JSON.stringify(gladys.fake.sceneEvents).includes(TRIGGERS.PRICE_BELOW_THRESHOLD));
  assert.ok(JSON.stringify(gladys.fake.sceneEvents).includes(TRIGGERS.TOMORROW_PRICES_AVAILABLE));
});

test('the poller applies the refresh interval', async () => {
  useApi([{ today: day(20), tomorrow: day() }]);
  const gladys = createFakeGladys();
  const [device] = await buildDiscoveredDevices(gladys, config);
  const poll = createPoller();
  assert.equal(await poll(gladys, device, config), true);
  assert.equal(await poll(gladys, device, config), false, 'not due yet');
});

test('the refresh_prices scene action returns its outputs', async () => {
  useApi([{ today: day(20, 30), tomorrow: day() }]);
  const gladys = createFakeGladys();
  const out = await SCENE_ACTIONS.refresh_prices(gladys, { fields: {}, config });
  assert.deepEqual(out, { current_price: 0.2, slots_today: 2, slots_tomorrow: 0 });
  await assert.rejects(
    SCENE_ACTIONS.refresh_prices(gladys, { fields: {}, config: normalizeConfig() }),
    /not configured/,
  );
});

test('the test_login action reports the contracts found', async () => {
  useApi([]);
  const message = await contractDevice.actions.test_login(createFakeGladys(), { config });
  assert.match(message.en, /1 electricity contract/);
});

test('the widget content is valid and references published features', async () => {
  useApi([]);
  const gladys = createFakeGladys();
  const content = await WIDGETS[PRICES_WIDGET].get(gladys, {
    settings: {},
    language: 'en',
    units: 'metric',
    config,
  });
  assert.deepEqual(validateWidgetContent(content), []);
  const [device] = await buildDiscoveredDevices(gladys, config);
  const ids = new Set(device.features.map((f) => f.external_id));
  for (const c of content.components.filter((c) => c.device_feature)) {
    assert.ok(ids.has(c.device_feature));
  }
  const empty = await WIDGETS[PRICES_WIDGET].get(gladys, { config: normalizeConfig() });
  assert.deepEqual(validateWidgetContent(empty), []);
});
