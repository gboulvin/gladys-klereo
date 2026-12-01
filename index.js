// -----------------------------------------------------------------------------
// Entry point of the Klereo integration (Gladys external integration).
//
// SDK wiring only: the handlers are registered BEFORE connect(), the Klereo
// logic lives in src/pool.js and src/klereo/api.js. The SDK reads
// GLADYS_HOST_API_URL, GLADYS_INTEGRATION_TOKEN and GLADYS_INTEGRATION_SELECTOR
// from the environment by itself.
// -----------------------------------------------------------------------------

import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { normalizeConfig } from './src/config.js';
import { text } from './src/i18n.js';
import { MESSAGES, PoolService } from './src/pool.js';
import { SCENE_ACTIONS } from './src/scenes.js';
import { WIDGETS, refreshWidgets } from './src/widgets.js';

const gladys = new GladysIntegration();
const service = new PoolService(gladys);
let config = normalizeConfig();

// Publish the pools of the account as discoverable devices.
async function publishPools() {
  if (!service.isConfigured) {
    return;
  }
  await gladys.publishDiscoveredDevices(await service.discover());
}

gladys.onScanRequest(async () => {
  logger.info('onScanRequest -> publishing the pools');
  await publishPools();
});

// A user command on an output switch.
gladys.onSetValue(async (device, feature, value) => {
  logger.info(`onSetValue <- ${feature.external_id} = ${value}`);
  await service.setValue(device, feature, value);
});

// Gladys polls once a minute; the service reads Klereo at the configured pace.
gladys.onPoll(async (device) => {
  if (!service.isConfigured) {
    return;
  }
  if (!(await service.poll(device))) {
    logger.debug(`onPoll skipped (not due) for ${device.external_id}`);
  }
});

// Manifest action: the "Test the connection" button of the Configuration screen.
gladys.onAction('test_connection', async () => {
  if (!service.isConfigured) {
    return MESSAGES.notConfigured;
  }
  try {
    const count = await service.countPools();
    return text(
      `Connected to Klereo Connect: ${count} pool(s) found.`,
      `Connecté à Klereo Connect : ${count} piscine(s) trouvée(s).`,
      `Mit Klereo Connect verbunden: ${count} Pool(s) gefunden.`,
      `Conectado a Klereo Connect: ${count} piscina(s) encontrada(s).`,
    );
  } catch (err) {
    logger.error('test_connection failed', err.message);
    return text(
      `Connection failed: ${err.message}`,
      `Connexion impossible : ${err.message}`,
      `Verbindung fehlgeschlagen: ${err.message}`,
      `Conexión fallida: ${err.message}`,
    );
  }
});

for (const [actionKey, handler] of Object.entries(SCENE_ACTIONS)) {
  gladys.onSceneAction(actionKey, (fields) => handler(service, { fields }));
}

for (const [widgetKey, widget] of Object.entries(WIDGETS)) {
  gladys.onWidgetGet(widgetKey, (request) => widget.get(service, request));
  if (typeof widget.action === 'function') {
    gladys.onWidgetAction(widgetKey, (actionKey, params, { settings }) =>
      widget.action(service, { actionKey, params, settings }),
    );
  }
}

gladys.onConfigUpdated(async (newConfig) => {
  logger.info('onConfigUpdated -> new configuration received');
  config = normalizeConfig(newConfig);
  service.configure(config);
  await initialize();
});

async function initialize() {
  if (!service.isConfigured) {
    await gladys.setConnectionStatus(false, MESSAGES.notConfigured);
    return;
  }
  try {
    await publishPools();
    refreshWidgets(gladys);
    await gladys.setConnectionStatus(true);
  } catch (err) {
    logger.error('Klereo initialization failed', err.message);
    await gladys
      .setConnectionStatus(
        false,
        text(
          'Could not reach Klereo Connect, check the login and the password.',
          'Klereo Connect est injoignable, vérifiez identifiant et mot de passe.',
          'Klereo Connect nicht erreichbar, prüfen Sie Login und Passwort.',
          'No se puede acceder a Klereo Connect, compruebe usuario y contraseña.',
        ),
      )
      .catch(() => {});
  }
}

gladys.on('connected', async () => {
  try {
    config = normalizeConfig(await gladys.getConfig());
    service.configure(config);
    await initialize();
  } catch (err) {
    logger.error('Post-connection initialization failed', err.message);
  }
});

gladys.handleShutdown((signal) => {
  logger.info(`Received ${signal} -> graceful shutdown`);
});

logger.info('Starting the Klereo integration...');
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
