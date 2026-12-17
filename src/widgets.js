// -----------------------------------------------------------------------------
// Dashboard widgets (manifest `widgets`), keyed like the manifest and
// registered by index.js with `gladys.onWidgetGet`. The content is
// declarative: the core renders it with its own theme and translations.
// -----------------------------------------------------------------------------

import { createLogger, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { hasCredentials } from './config.js';
import { FEATURE, buildDevice, getContracts } from './devices/contract.js';

const logger = createLogger({ name: 'widgets' });

export const PRICES_WIDGET = 'prices';

const featureId = (device, key) =>
  device.features.find((f) => f.external_id.endsWith(key)).external_id;

const MESSAGES = {
  noLogin: {
    en: 'Enter your LichtBlick e-mail and password in the integration settings.',
    fr: "Saisissez votre e-mail et votre mot de passe LichtBlick dans les réglages de l'intégration.",
    de: 'Gib deine LichtBlick-E-Mail und dein Passwort in den Einstellungen der Integration ein.',
    es: 'Introduce tu correo y contraseña de LichtBlick en los ajustes de la integración.',
  },
  noContract: {
    en: 'No electricity contract found on this account.',
    fr: "Aucun contrat d'électricité trouvé sur ce compte.",
    de: 'Kein Stromvertrag in diesem Konto gefunden.',
    es: 'No se encontró ningún contrato de electricidad en esta cuenta.',
  },
  error: {
    en: 'LichtBlick is unreachable right now.',
    fr: 'LichtBlick est injoignable pour le moment.',
    de: 'LichtBlick ist derzeit nicht erreichbar.',
    es: 'LichtBlick no está disponible en este momento.',
  },
};

const text = (message) => ({
  ttl_seconds: 60,
  components: [{ type: 'text', text: message }],
});

export const WIDGETS = {
  [PRICES_WIDGET]: {
    async get(gladys, { config }) {
      logger.debug(`onWidgetGet <- ${PRICES_WIDGET}`);
      if (!hasCredentials(config)) {
        return text(MESSAGES.noLogin);
      }
      let contracts;
      try {
        contracts = await getContracts(config);
      } catch (err) {
        logger.error('Widget: contracts unavailable', err.message);
        return text(MESSAGES.error);
      }
      if (contracts.length === 0) {
        return text(MESSAGES.noContract);
      }
      const device = buildDevice(gladys, contracts[0]);
      const tile = (key, label, icon) => ({
        type: 'value',
        label,
        icon,
        device_feature: featureId(device, key),
      });
      return {
        ttl_seconds: 3600,
        components: [
          // Live tiles: they follow the published states, no TTL involved.
          tile(FEATURE.CURRENT, { en: 'Now', fr: 'Maintenant', de: 'Jetzt', es: 'Ahora' }, 'zap'),
          tile(
            FEATURE.NEXT,
            { en: 'Next', fr: 'Suivant', de: 'Nächster', es: 'Siguiente' },
            'clock',
          ),
          tile(
            FEATURE.MIN_TODAY,
            { en: 'Lowest', fr: 'Minimum', de: 'Niedrigster', es: 'Mínimo' },
            'arrow-down',
          ),
          tile(
            FEATURE.MAX_TODAY,
            { en: 'Highest', fr: 'Maximum', de: 'Höchster', es: 'Máximo' },
            'arrow-up',
          ),
          {
            type: 'status',
            items: [
              {
                label: { en: 'Contract', fr: 'Contrat', de: 'Vertrag', es: 'Contrato' },
                icon: 'file-text',
                value: contracts[0].name.slice(0, 40),
                color: WIDGET_COLORS.NEUTRAL,
              },
              {
                label: { en: 'Unit', fr: 'Unité', de: 'Einheit', es: 'Unidad' },
                icon: 'info',
                value: '€/kWh',
                color: WIDGET_COLORS.NEUTRAL,
              },
            ],
          },
        ],
      };
    },
  },
};

/** Ask the core to re-pull every widget now (config or connection changed). */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
