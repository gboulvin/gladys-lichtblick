// -----------------------------------------------------------------------------
// Entry point of the Gladys external integration.
//
// Role of this file: wire the SDK to the LichtBlick contract device (src/devices/). It holds
// NO business logic: the work lives in src/. This
// file only:
//   1. instantiates the SDK (connection, auth, reconnection: handled for you);
//   2. registers the event handlers BEFORE connect();
//   3. connects and publishes the discovered devices.
//
// Environment variables provided by the Gladys supervisor to the container:
//   - GLADYS_HOST_API_URL         (host API URL)
//   - GLADYS_INTEGRATION_TOKEN    (integration-scoped JWT)
//   - GLADYS_INTEGRATION_SELECTOR (integration identifier)
// The SDK reads them automatically: `new GladysIntegration()` is enough.
// -----------------------------------------------------------------------------

import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { hasCredentials, normalizeConfig } from './src/config.js';
import { buildDiscoveredDevices, contractDevice } from './src/devices/contract.js';
import { createPoller } from './src/devices/index.js';
import { SCENE_ACTIONS } from './src/scenes.js';
import { WIDGETS, refreshWidgets } from './src/widgets.js';

const gladys = new GladysIntegration();

// Current configuration (hot-reloaded via onConfigUpdated).
let config = normalizeConfig();

// Publish the contracts of the account as devices (idempotent upsert).
async function publishDevices() {
  if (!hasCredentials(config)) {
    return;
  }
  await gladys.publishDiscoveredDevices(await buildDiscoveredDevices(gladys, config));
}

// --- Discovery: Gladys asks for the list of devices --------------------------
gladys.onScanRequest(async () => {
  logger.info('onScanRequest -> publishing the contracts');
  await publishDevices();
});

// --- Polling: Gladys asks to refresh a device --------------------------------
const pollDevice = createPoller();
gladys.onPoll(async (device) => {
  if (!(await pollDevice(gladys, device, config))) {
    logger.debug(`onPoll skipped (not due) for ${device.external_id}`);
  }
});

// --- Manifest actions: buttons in the Configuration screen -------------------
for (const [actionKey, handler] of Object.entries(contractDevice.actions)) {
  gladys.onAction(actionKey, (fields) => handler(gladys, { fields, config }));
}

// --- Scene actions (triggers are fired by src/devices/contract.js) -----------
for (const [actionKey, handler] of Object.entries(SCENE_ACTIONS)) {
  gladys.onSceneAction(actionKey, (fields) => handler(gladys, { fields, config }));
}

// --- Dashboard widgets -------------------------------------------------------
for (const [widgetKey, widget] of Object.entries(WIDGETS)) {
  gladys.onWidgetGet(widgetKey, (request) => widget.get(gladys, { ...request, config }));
}

// --- Configuration updated by the user ---------------------------------------
gladys.onConfigUpdated(async (newConfig) => {
  logger.info('onConfigUpdated -> new configuration received');
  config = normalizeConfig(newConfig);
  await initialize();
});

// Publish the devices, report the status of the LichtBlick connection.
async function initialize() {
  if (!hasCredentials(config)) {
    await gladys.setConnectionStatus(false, {
      en: 'Enter your LichtBlick e-mail and password.',
      fr: 'Saisissez votre e-mail et votre mot de passe LichtBlick.',
      de: 'Gib deine LichtBlick-E-Mail und dein Passwort ein.',
      es: 'Introduce tu correo y contraseña de LichtBlick.',
    });
    return;
  }
  try {
    await publishDevices();
    await gladys.setConnectionStatus(true);
  } catch (err) {
    // Never log the credentials: the message of a LichtBlickError has none.
    logger.error(`LichtBlick connection failed: ${err.message}`);
    await gladys
      .setConnectionStatus(false, {
        en: 'LichtBlick refused the connection, check your e-mail and password.',
        fr: 'LichtBlick a refusé la connexion, vérifiez votre e-mail et votre mot de passe.',
        de: 'LichtBlick hat die Verbindung abgelehnt, prüfe E-Mail und Passwort.',
        es: 'LichtBlick rechazó la conexión, revisa tu correo y contraseña.',
      })
      .catch(() => {});
  }
  refreshWidgets(gladys);
}

// --- Connection lifecycle ----------------------------------------------------
gladys.on('connected', async () => {
  try {
    config = normalizeConfig(await gladys.getConfig());
    await initialize();
  } catch (err) {
    logger.error('Post-connection initialization failed', err);
  }
});

// --- Graceful shutdown (the SDK disconnects and exits 0) ---------------------
gladys.handleShutdown((signal) => {
  logger.info(`Received ${signal} -> graceful shutdown`);
});

// --- Startup -----------------------------------------------------------------
logger.info('Starting the LichtBlick integration...');
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
