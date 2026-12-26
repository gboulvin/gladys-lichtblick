// -----------------------------------------------------------------------------
// LichtBlick cloud client.
//
// LichtBlick publishes no official API: this talks to the same backend as its
// mobile app (Azure AD B2C login, then GraphQL), like the community projects
// it is modelled on. It may change without notice, so every field is read
// defensively. Prices are quarter-hour points in cents/kWh; the integration
// publishes them in EUR/kWh.
// -----------------------------------------------------------------------------

const B2C_URL =
  'https://anmelden.lichtblick.de/lichtblickitb2cprod.onmicrosoft.com/oauth2/v2.0/token?p=b2c_1a_ropc_signin';
const B2C_CLIENT_ID = 'c6079bc3-9572-4da7-abb7-b69694239976';
const B2C_SCOPE =
  'openid offline_access profile ' +
  'https://lichtblickitb2cprod.onmicrosoft.com/graph-gateway/app-backend.access ' +
  'https://lichtblickitb2cprod.onmicrosoft.com/graph-gateway/service-view.access';
const GRAPH_URL = 'https://graph.lichtblick.de/';
const GRAPH_HEADERS = {
  'apollographql-client-name': 'lichtblick-app-android',
  'apollographql-client-version': '3.9.0',
};
const TIME_ZONE = 'Europe/Berlin';
const DEFAULT_SLOT_MS = 15 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 20_000;

const CONTRACTS_QUERY = `query SelectableContracts {
  b2cCustomer { __typename id appSelectableContracts { __typename
    contracts { __typename b2cContractId productName category
      address { __typename city postCode } } } }
}`;

const CURVE_FRAGMENT = `fragment Curve on EnergyPriceCurvesPayload { __typename
  energyPriceCurvesResponse { __typename
    energyPricesInCents { __typename valueInCents time }
    minAvgPriceRange { __typename startTime endTime averagePrice }
    maxAvgPriceRange { __typename startTime endTime averagePrice }
    averagePriceInCents } }`;

const PRICES_QUERY = `query EnergyPriceCurves($contractId: Int!, $startToday: DateTime!,
  $endToday: DateTime!, $startTomorrow: DateTime!, $endTomorrow: DateTime!) {
  todayPriceCurves: energyPriceCurves(input: { powerCloudContractId: $contractId,
    priceCurveAggregation: DAY, start: $startToday, end: $endToday }) { __typename ...Curve }
  tomorrowPriceCurves: energyPriceCurves(input: { powerCloudContractId: $contractId,
    priceCurveAggregation: DAY, start: $startTomorrow, end: $endTomorrow }) { __typename ...Curve }
}
${CURVE_FRAGMENT}`;

/** Error with a stable `code` ('auth', 'rate_limit', 'network', 'api'). */
export class LichtBlickError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'LichtBlickError';
    this.code = code;
  }
}

// Built once: Intl formatters hold native memory the GC does not see, so one
// per call made the container's memory grow.
const BERLIN_TIME_FORMAT = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
});
const BERLIN_DATE_FORMAT = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
});

// Offset (ms) of Europe/Berlin from UTC at a given instant.
function berlinOffsetMs(ts) {
  const parts = Object.fromEntries(
    BERLIN_TIME_FORMAT.formatToParts(new Date(ts)).map((p) => [p.type, Number(p.value)]),
  );
  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, 0);
  return asUtc - Math.floor(ts / 60000) * 60000;
}

/**
 * Midnight in Berlin, `dayOffset` calendar days after the day of `nowMs`, as
 * an ISO 8601 string with its offset. Calendar days, not +24 h: the DST days
 * last 23 or 25 hours.
 */
export function berlinMidnight(nowMs, dayOffset = 0) {
  const parts = Object.fromEntries(
    BERLIN_DATE_FORMAT.formatToParts(new Date(nowMs)).map((p) => [p.type, Number(p.value)]),
  );
  const wallMs = Date.UTC(parts.year, parts.month - 1, parts.day + dayOffset);
  const guess = wallMs - berlinOffsetMs(wallMs);
  const offset = berlinOffsetMs(guess);
  const instant = wallMs - offset;
  const sign = offset < 0 ? '-' : '+';
  const abs = Math.abs(offset) / 60000;
  const hh = String(Math.floor(abs / 60)).padStart(2, '0');
  const mm = String(abs % 60).padStart(2, '0');
  const local = new Date(wallMs).toISOString().slice(0, 19);
  return { iso: `${local}${sign}${hh}:${mm}`, instant };
}

const round = (value, digits = 5) => Number(value.toFixed(digits));

/** Clean one day of the API response: points sorted, in EUR/kWh, with stats. */
export function parseDay(payload) {
  const response = payload?.energyPriceCurvesResponse ?? {};
  const points = (response.energyPricesInCents ?? [])
    .filter(
      (p) => p && p.time && !String(p.time).startsWith('0001-') && Number.isFinite(p.valueInCents),
    )
    .map((p) => ({ start: Date.parse(p.time), price: round(p.valueInCents / 100) }))
    .filter((p) => Number.isFinite(p.start))
    .sort((a, b) => a.start - b.start);
  // A slot lasts until the next one (the last one repeats the previous step).
  const slots = points.map((p, i) => {
    const next = points[i + 1]?.start;
    const prev = points[i - 1]?.start;
    const duration = next ? next - p.start : prev ? p.start - prev : DEFAULT_SLOT_MS;
    return { ...p, end: p.start + duration };
  });
  if (slots.length === 0) {
    return { slots, average: null, min: null, max: null };
  }
  const prices = slots.map((s) => s.price);
  const average = Number.isFinite(response.averagePriceInCents)
    ? response.averagePriceInCents / 100
    : prices.reduce((a, b) => a + b, 0) / prices.length;
  return {
    slots,
    average: round(average),
    min: Math.min(...prices),
    max: Math.max(...prices),
  };
}

/** The slot covering `nowMs` and the one after it, among today's and tomorrow's. */
export function currentAndNext(slots, nowMs) {
  const index = slots.findIndex((s) => s.start <= nowMs && nowMs < s.end);
  return {
    current: index >= 0 ? slots[index] : null,
    next: index >= 0 ? (slots[index + 1] ?? null) : null,
  };
}

export function createClient({ email, password, fetchImpl = fetch, now = Date.now }) {
  let session = null; // { accessToken, refreshToken, expiresAt }

  async function request(url, options) {
    let response;
    try {
      response = await fetchImpl(url, {
        ...options,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      throw new LichtBlickError('network', `Network error: ${err.message}`);
    }
    let body = null;
    try {
      body = await response.json();
    } catch {
      // Not JSON: reported below from the status.
    }
    return { status: response.status, body };
  }

  async function tokenRequest(fields) {
    const { status, body } = await request(B2C_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: B2C_CLIENT_ID, scope: B2C_SCOPE, ...fields }),
    });
    if (status === 429) {
      throw new LichtBlickError('rate_limit', 'Too many login attempts, retry later.');
    }
    if (!body?.access_token) {
      // Never include the password or the tokens in an error message.
      throw new LichtBlickError('auth', `Login refused: ${body?.error ?? `HTTP ${status}`}`);
    }
    session = {
      accessToken: body.access_token,
      // B2C rotates the refresh token: keep the old one when no new one comes.
      refreshToken: body.refresh_token ?? session?.refreshToken ?? null,
      expiresAt: now() + (Number(body.expires_in) || 3600) * 1000,
    };
  }

  async function getToken() {
    if (session && session.expiresAt > now() + 60_000) {
      return session.accessToken;
    }
    if (session?.refreshToken) {
      try {
        await tokenRequest({ grant_type: 'refresh_token', refresh_token: session.refreshToken });
        return session.accessToken;
      } catch (err) {
        if (err.code === 'network' || err.code === 'rate_limit') {
          throw err;
        }
        // Refresh refused: fall back to a password login.
      }
    }
    await tokenRequest({ grant_type: 'password', username: email, password });
    return session.accessToken;
  }

  async function graphql(query, variables, operationName) {
    const token = await getToken();
    const { status, body } = await request(GRAPH_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...GRAPH_HEADERS,
      },
      body: JSON.stringify({ query, variables, operationName }),
    });
    if (status === 401) {
      session = null;
      throw new LichtBlickError('auth', 'The access token was refused.');
    }
    if (!body?.data) {
      const first = Array.isArray(body?.errors) ? body.errors[0] : null;
      throw new LichtBlickError('api', first?.message?.slice(0, 200) ?? `HTTP ${status}`);
    }
    return body.data;
  }

  return {
    /** The electricity contracts of the account: [{ id, name, city, postCode }]. */
    async listContracts() {
      const data = await graphql(CONTRACTS_QUERY, undefined, 'SelectableContracts');
      const contracts = data.b2cCustomer?.appSelectableContracts?.contracts ?? [];
      return contracts
        .filter((c) => c?.category === 'POWER' && Number.isInteger(c.b2cContractId))
        .map((c) => ({
          id: c.b2cContractId,
          name: c.productName ?? 'LichtBlick',
          city: c.address?.city ?? null,
          postCode: c.address?.postCode ?? null,
        }));
    },

    /** Today's and tomorrow's price curves of a contract. */
    async fetchPrices(contractId) {
      const nowMs = now();
      const data = await graphql(
        PRICES_QUERY,
        {
          contractId,
          startToday: berlinMidnight(nowMs, 0).iso,
          endToday: berlinMidnight(nowMs, 1).iso,
          startTomorrow: berlinMidnight(nowMs, 1).iso,
          endTomorrow: berlinMidnight(nowMs, 2).iso,
        },
        'EnergyPriceCurves',
      );
      const today = parseDay(data.todayPriceCurves);
      const tomorrow = parseDay(data.tomorrowPriceCurves);
      return {
        today,
        tomorrow,
        ...currentAndNext([...today.slots, ...tomorrow.slots], nowMs),
        fetchedAt: nowMs,
      };
    },
  };
}
