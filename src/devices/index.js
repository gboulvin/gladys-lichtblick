// -----------------------------------------------------------------------------
// Device registry and poll dispatch. One device type for now (the contract),
// see contract.js.
// -----------------------------------------------------------------------------

import { DEVICE_POLL_FREQUENCIES } from '@gladysassistant/integration-sdk';
import { hasCredentials } from '../config.js';
import { buildDiscoveredDevices, contractDevice } from './contract.js';

export const DEVICE_BLUEPRINTS = [contractDevice];

// Every scene trigger key the code fires: each must be declared in the
// manifest `scene_triggers`, or the core answers 404 (see the tests).
export { TRIGGERS } from './contract.js';
export { buildDiscoveredDevices };

// Gladys' poll ticks drift by a few milliseconds: a read due within the next
// half-minute runs now, so a 900 s interval does not slip to 960 s.
const POLL_TOLERANCE_MS = DEVICE_POLL_FREQUENCIES.EVERY_MINUTES / 2;

/**
 * Create the `onPoll` dispatcher. Gladys polls at most once a minute; the
 * slower interval the user chose (`poll_frequency`, seconds) is applied by
 * skipping the polls in between. Resolves `true` when the prices were read.
 * A read that throws is retried at the next poll.
 */
export function createPoller() {
  const lastReads = new Map();
  return async function pollDevice(gladys, device, config) {
    if (!hasCredentials(config)) {
      return false;
    }
    const now = Date.now();
    const lastRead = lastReads.get(device.external_id);
    if (
      lastRead !== undefined &&
      now - lastRead < config.poll_frequency * 1000 - POLL_TOLERANCE_MS
    ) {
      return false;
    }
    await contractDevice.onPoll(gladys, config, device);
    lastReads.set(device.external_id, now);
    return true;
  };
}
