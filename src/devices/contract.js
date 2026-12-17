// -----------------------------------------------------------------------------
// Device type: LICHTBLICK CONTRACT (dynamic tariff).
//
// One device per electricity contract of the LichtBlick account. Its sensors
// carry the quarter-hour price now and next, and the statistics of the day.
// The platform id is LichtBlick's contract id: stable, never a label.
// -----------------------------------------------------------------------------

import {
  createLogger,
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
  DEVICE_POLL_FREQUENCIES,
} from '@gladysassistant/integration-sdk';
import { hasCredentials } from '../config.js';
import { createClient } from '../lichtblick.js';

export const DEVICE_TYPE = 'contract';
export const TRIGGERS = {
  PRICE_BELOW_THRESHOLD: 'price_below_threshold',
  TOMORROW_PRICES_AVAILABLE: 'tomorrow_prices_available',
};

const logger = createLogger({ name: DEVICE_TYPE });

// Feature keys, kept in one place so discovery and polling always agree.
export const FEATURE = {
  CURRENT: 'current_price',
  NEXT: 'next_price',
  AVERAGE_TODAY: 'average_today',
  MIN_TODAY: 'min_today',
  MAX_TODAY: 'max_today',
  AVERAGE_TOMORROW: 'average_tomorrow',
};

const FEATURE_NAMES = {
  [FEATURE.CURRENT]: 'Current price',
  [FEATURE.NEXT]: 'Next price',
  [FEATURE.AVERAGE_TODAY]: 'Average price today',
  [FEATURE.MIN_TODAY]: 'Lowest price today',
  [FEATURE.MAX_TODAY]: 'Highest price today',
  [FEATURE.AVERAGE_TOMORROW]: 'Average price tomorrow',
};

// --- Client and contract cache ----------------------------------------------
let clientFactory = createClient;
let client = null;
let clientKey = null;
let contractsCache = null; // { at, list }
const CONTRACTS_TTL_MS = 60 * 60 * 1000;

// Per-contract memory used to fire a trigger on a CHANGE only.
const memory = new Map();

/** Test hook: swap the HTTP client factory and forget everything. */
export function resetState(factory = createClient) {
  clientFactory = factory;
  client = null;
  clientKey = null;
  contractsCache = null;
  memory.clear();
}

export function getClient(config) {
  const key = `${config.email}\n${config.password}`;
  if (!client || clientKey !== key) {
    client = clientFactory({ email: config.email, password: config.password });
    clientKey = key;
    contractsCache = null;
  }
  return client;
}

/** The contracts to expose: all the electricity ones, or the chosen one. */
export async function getContracts(config, { force = false } = {}) {
  if (!hasCredentials(config)) {
    return [];
  }
  const api = getClient(config);
  if (force || !contractsCache || Date.now() - contractsCache.at > CONTRACTS_TTL_MS) {
    contractsCache = { at: Date.now(), list: await api.listContracts() };
  }
  const { list } = contractsCache;
  return config.contract_id === null ? list : list.filter((c) => c.id === config.contract_id);
}

const idsOf = (gladys, contract) => gladys.externalIds(DEVICE_TYPE, String(contract.id));

function priceFeature(ids, key) {
  return {
    name: FEATURE_NAMES[key],
    external_id: ids.feature(key),
    category: DEVICE_FEATURE_CATEGORIES.CURRENCY,
    type: DEVICE_FEATURE_TYPES.CURRENCY.DECIMAL,
    unit: DEVICE_FEATURE_UNITS.EURO,
    min: -1,
    max: 5,
    read_only: true,
    has_feedback: false,
    keep_history: true,
  };
}

export function buildDevice(gladys, contract) {
  const ids = idsOf(gladys, contract);
  return {
    name: `LichtBlick ${contract.name}`,
    external_id: ids.device,
    // The user's refresh interval is applied by the poll dispatcher.
    should_poll: true,
    poll_frequency: DEVICE_POLL_FREQUENCIES.EVERY_MINUTES,
    features: Object.values(FEATURE).map((key) => priceFeature(ids, key)),
  };
}

export async function buildDiscoveredDevices(gladys, config) {
  const contracts = await getContracts(config, { force: true });
  return contracts.map((contract) => buildDevice(gladys, contract));
}

export async function findContractByDevice(gladys, config, device) {
  const contracts = await getContracts(config);
  return contracts.find((c) => idsOf(gladys, c).device === device.external_id) ?? null;
}

/**
 * Read the prices of a contract, publish the sensors and fire the triggers.
 * Resolves a summary (used by the scene action and the Configuration button).
 */
export async function refreshContract(gladys, config, contract) {
  const prices = await getClient(config).fetchPrices(contract.id);
  const ids = idsOf(gladys, contract);
  const { today, tomorrow, current, next } = prices;

  const values = {
    [FEATURE.CURRENT]: current?.price,
    [FEATURE.NEXT]: next?.price,
    [FEATURE.AVERAGE_TODAY]: today.average,
    [FEATURE.MIN_TODAY]: today.min,
    [FEATURE.MAX_TODAY]: today.max,
    [FEATURE.AVERAGE_TOMORROW]: tomorrow.average,
  };
  const states = Object.entries(values)
    .filter(([, value]) => Number.isFinite(value))
    .map(([key, state]) => ({ device_feature_external_id: ids.feature(key), state }));
  if (states.length > 0) {
    await gladys.publishStates(states);
  }

  await fireTriggers(gladys, config, contract, ids, prices);

  return {
    contract: contract.name,
    current_price: current?.price ?? null,
    slots_today: today.slots.length,
    slots_tomorrow: tomorrow.slots.length,
  };
}

// The first read after a start only records the state: a restart must not
// replay a trigger that already fired.
async function fireTriggers(gladys, config, contract, ids, { tomorrow, current }) {
  const before = memory.get(contract.id);
  const cheap = current ? current.price < config.cheap_threshold : null;
  const tomorrowKey = tomorrow.slots.length > 0 ? tomorrow.slots[0].start : null;
  memory.set(contract.id, { cheap, tomorrowKey });
  if (!before) {
    return;
  }
  if (cheap === true && before.cheap === false) {
    await gladys.publishSceneEvent(TRIGGERS.PRICE_BELOW_THRESHOLD, {
      device: ids.device,
      price: current.price,
      threshold: config.cheap_threshold,
      until: new Date(current.end).toISOString(),
    });
  }
  if (tomorrowKey !== null && tomorrowKey !== before.tomorrowKey) {
    await gladys.publishSceneEvent(TRIGGERS.TOMORROW_PRICES_AVAILABLE, {
      device: ids.device,
      slots: tomorrow.slots.length,
      average: tomorrow.average,
      lowest: tomorrow.min,
      highest: tomorrow.max,
    });
  }
}

export const contractDevice = {
  key: DEVICE_TYPE,

  async onPoll(gladys, config, device) {
    const contract = await findContractByDevice(gladys, config, device);
    if (!contract) {
      return;
    }
    logger.info(`Polling prices of contract ${contract.id}`);
    await refreshContract(gladys, config, contract);
  },

  // Manifest actions (Configuration screen buttons).
  actions: {
    async test_login(gladys, { config }) {
      if (!hasCredentials(config)) {
        throw new Error('Enter your LichtBlick e-mail and password first.');
      }
      const contracts = await getContracts(config, { force: true });
      return {
        en: `Login OK: ${contracts.length} electricity contract(s) found.`,
        fr: `Connexion réussie : ${contracts.length} contrat(s) d'électricité trouvé(s).`,
        de: `Anmeldung erfolgreich: ${contracts.length} Stromvertrag/-verträge gefunden.`,
        es: `Conexión correcta: ${contracts.length} contrato(s) de electricidad encontrado(s).`,
      };
    },
  },
};
