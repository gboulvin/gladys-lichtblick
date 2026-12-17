// -----------------------------------------------------------------------------
// Integration configuration, filled in by the user from the manifest
// `config_schema`. This module only provides defaults and normalizes the
// object received from the SDK, so the rest of the code never meets
// `undefined`.
// -----------------------------------------------------------------------------

// MUST stay consistent with the `default` values of the manifest config_schema.
export const DEFAULT_CONFIG = {
  // EUR/kWh under which the `price_below_threshold` trigger fires.
  cheap_threshold: 0.2,
  // Seconds between two reads of the prices (Gladys polls once a minute).
  poll_frequency: 900,
};

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const contractId = Number.parseInt(raw.contract_id, 10);
  const threshold = Number(raw.cheap_threshold);
  const frequency = Number(raw.poll_frequency);
  return {
    email: typeof raw.email === 'string' ? raw.email.trim() : '',
    password: typeof raw.password === 'string' ? raw.password : '',
    // Optional: empty means "every electricity contract of the account".
    contract_id: Number.isInteger(contractId) ? contractId : null,
    cheap_threshold:
      raw.cheap_threshold === undefined || raw.cheap_threshold === '' || !Number.isFinite(threshold)
        ? DEFAULT_CONFIG.cheap_threshold
        : threshold,
    poll_frequency:
      raw.poll_frequency === undefined || raw.poll_frequency === '' || !Number.isFinite(frequency)
        ? DEFAULT_CONFIG.poll_frequency
        : Math.max(60, frequency),
  };
}

export const hasCredentials = (config) => Boolean(config.email && config.password);
