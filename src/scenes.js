// -----------------------------------------------------------------------------
// Scene actions (manifest `scene_actions`), keyed like the manifest, registered
// by index.js with `gladys.onSceneAction`. Scene TRIGGERS are fired by
// src/devices/contract.js (`publishSceneEvent`).
//
// Rules: `fields` arrive resolved; resolve scalar `outputs`; a throw fails this
// action only; never fire a scene event as a consequence of an action (a scene
// bound to it would loop).
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { hasCredentials } from './config.js';
import { findContractByDevice, getContracts, refreshContract } from './devices/contract.js';

const logger = createLogger({ name: 'scenes' });

export const SCENE_ACTIONS = {
  // Read the prices now instead of waiting for the next poll.
  async refresh_prices(gladys, { fields, config }) {
    logger.info('Scene action refresh_prices');
    if (!hasCredentials(config)) {
      throw new Error('LichtBlick e-mail and password are not configured.');
    }
    const contract = fields.contract
      ? await findContractByDevice(gladys, config, { external_id: fields.contract })
      : (await getContracts(config))[0];
    if (!contract) {
      throw new Error('No matching LichtBlick contract.');
    }
    const summary = await refreshContract(gladys, config, contract);
    return {
      current_price: summary.current_price,
      slots_today: summary.slots_today,
      slots_tomorrow: summary.slots_tomorrow,
    };
  },
};
