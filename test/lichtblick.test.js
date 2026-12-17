import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  LichtBlickError,
  berlinMidnight,
  createClient,
  currentAndNext,
  parseDay,
} from '../src/lichtblick.js';

const json = (body, status = 200) => ({ status, json: async () => body });

// 2026-12-17 12:00 UTC = 13:00 in Berlin (CET, UTC+1).
const NOW = Date.UTC(2026, 11, 17, 12, 0, 0);

const curve = (points, average) => ({
  energyPriceCurvesResponse: {
    energyPricesInCents: points.map(([time, valueInCents]) => ({ time, valueInCents })),
    averagePriceInCents: average,
  },
});

test('berlinMidnight handles winter, summer and DST days', () => {
  assert.equal(berlinMidnight(NOW, 0).iso, '2026-12-17T00:00:00+01:00');
  assert.equal(berlinMidnight(NOW, 1).iso, '2026-12-18T00:00:00+01:00');
  const summer = Date.UTC(2026, 6, 1, 10);
  assert.equal(berlinMidnight(summer, 0).iso, '2026-07-01T00:00:00+02:00');
  // The 2026 spring DST change is on March 29: that day lasts 23 hours.
  const before = Date.UTC(2026, 2, 28, 12);
  const gap = berlinMidnight(before, 2).instant - berlinMidnight(before, 1).instant;
  assert.equal(gap, 23 * 3600 * 1000);
});

test('parseDay converts to EUR/kWh, sorts, drops null points and computes stats', () => {
  const day = parseDay(
    curve(
      [
        ['2026-12-17T13:15:00+01:00', 30],
        ['2026-12-17T13:00:00+01:00', 20],
        ['0001-01-01T00:00:00Z', 99],
      ],
      undefined,
    ),
  );
  assert.equal(day.slots.length, 2);
  assert.equal(day.slots[0].price, 0.2);
  assert.equal(day.slots[0].end, day.slots[1].start);
  assert.equal(day.min, 0.2);
  assert.equal(day.max, 0.3);
  assert.equal(day.average, 0.25);
  assert.deepEqual(parseDay(undefined), { slots: [], average: null, min: null, max: null });
});

test('currentAndNext finds the covering slot and its successor', () => {
  const { slots } = parseDay(
    curve([
      ['2026-12-17T12:45:00+01:00', 10],
      ['2026-12-17T13:00:00+01:00', 20],
      ['2026-12-17T13:15:00+01:00', 30],
    ]),
  );
  const { current, next } = currentAndNext(slots, NOW);
  assert.equal(current.price, 0.2);
  assert.equal(next.price, 0.3);
  assert.deepEqual(currentAndNext(slots, 0), { current: null, next: null });
});

function fakeApi({ loginStatus = 200 } = {}) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    if (url.includes('anmelden.lichtblick.de')) {
      const form = new URLSearchParams(options.body);
      if (loginStatus !== 200) return json({ error: 'invalid_grant' }, loginStatus);
      return json({
        access_token: `token-${form.get('grant_type')}`,
        refresh_token: 'refresh-1',
        expires_in: 3600,
      });
    }
    const { operationName } = JSON.parse(options.body);
    if (operationName === 'SelectableContracts') {
      return json({
        data: {
          b2cCustomer: {
            appSelectableContracts: {
              contracts: [
                { b2cContractId: 42, productName: 'ÖkoStrom Dynamic', category: 'POWER' },
                { b2cContractId: 43, productName: 'Gas', category: 'GAS' },
              ],
            },
          },
        },
      });
    }
    return json({
      data: {
        todayPriceCurves: curve([['2026-12-17T13:00:00+01:00', 20]]),
        tomorrowPriceCurves: curve([]),
      },
    });
  };
  return { calls, fetchImpl };
}

test('the client logs in, lists the electricity contracts and reuses its token', async () => {
  const { calls, fetchImpl } = fakeApi();
  const client = createClient({ email: 'a@b.de', password: 'secret', fetchImpl, now: () => NOW });
  assert.deepEqual(await client.listContracts(), [
    { id: 42, name: 'ÖkoStrom Dynamic', city: null, postCode: null },
  ]);
  const prices = await client.fetchPrices(42);
  assert.equal(prices.current.price, 0.2);
  assert.equal(prices.tomorrow.slots.length, 0);
  assert.equal(calls.filter((c) => c.url.includes('anmelden')).length, 1, 'one login only');
  assert.equal(calls[1].options.headers.Authorization, 'Bearer token-password');
});

test('a refused login is an auth error that never leaks the password', async () => {
  const { fetchImpl } = fakeApi({ loginStatus: 400 });
  const client = createClient({ email: 'a@b.de', password: 'hunter2', fetchImpl });
  await assert.rejects(client.listContracts(), (err) => {
    assert.ok(err instanceof LichtBlickError);
    assert.equal(err.code, 'auth');
    assert.ok(!err.message.includes('hunter2'));
    return true;
  });
});

test('HTTP 429 on login is a rate_limit error, a network failure a network error', async () => {
  const limited = createClient({
    email: 'a',
    password: 'b',
    fetchImpl: async () => json({}, 429),
  });
  await assert.rejects(limited.listContracts(), { code: 'rate_limit' });
  const down = createClient({
    email: 'a',
    password: 'b',
    fetchImpl: async () => {
      throw new Error('offline');
    },
  });
  await assert.rejects(down.listContracts(), { code: 'network' });
});
