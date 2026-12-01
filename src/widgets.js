// -----------------------------------------------------------------------------
// Dashboard widget `pool_status`: the essentials of one pool. The probe tiles
// are device-bound (live, they follow the published states); the status rows
// and the buttons are computed here from the last read of the pool.
// -----------------------------------------------------------------------------

import { createLogger, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { text } from './i18n.js';
import { OUT_FILTRATION, OUT_LIGHTING, isOutputOn } from './pool.js';

const logger = createLogger({ name: 'widgets' });

export const POOL_STATUS_WIDGET = 'pool_status';
const ACTIONS = { REFRESH: 'refresh' };

const ON = text('On', 'Marche', 'Ein', 'Encendido');
const OFF = text('Off', 'Arrêt', 'Aus', 'Apagado');

export const WIDGETS = {
  [POOL_STATUS_WIDGET]: {
    async get(service, { settings }) {
      logger.debug(`onWidgetGet <- ${POOL_STATUS_WIDGET}`);
      if (!service.isConfigured) {
        return {
          ttl_seconds: 300,
          components: [
            {
              type: 'text',
              text: text(
                'Enter your Klereo Connect login and password in the integration settings.',
                "Renseignez votre identifiant Klereo Connect dans les réglages de l'intégration.",
                'Geben Sie Ihre Klereo-Connect-Zugangsdaten in den Einstellungen ein.',
                'Introduzca sus credenciales de Klereo Connect en los ajustes.',
              ),
            },
          ],
        };
      }
      const poolId = await service.resolvePool(settings.pool);
      const details = await service.refresh(poolId);
      const outs = new Map((details.outs ?? []).map((out) => [out.index, out]));
      const alerts = (details.alerts ?? []).length;
      const components = [];

      const water = service.waterTemperatureFeature(poolId, details);
      const tiles = [
        water && {
          label: text('Water', 'Eau', 'Wasser', 'Agua'),
          icon: 'thermometer',
          feature: water,
        },
        ...service
          .probeFeatures(poolId, details, 3)
          .slice(0, 1)
          .map((feature) => ({
            label: 'pH',
            icon: 'droplet',
            feature,
          })),
        ...service
          .probeFeatures(poolId, details, 4)
          .slice(0, 1)
          .map((feature) => ({
            label: 'Redox',
            icon: 'activity',
            feature,
          })),
      ].filter(Boolean);
      for (const tile of tiles) {
        components.push({
          type: 'value',
          label: tile.label,
          icon: tile.icon,
          device_feature: tile.feature,
        });
      }

      const items = [];
      if (outs.has(OUT_FILTRATION)) {
        const on = isOutputOn(outs.get(OUT_FILTRATION));
        items.push({
          label: text('Filtration', 'Filtration', 'Filtration', 'Filtración'),
          icon: 'refresh-cw',
          value: on ? ON : OFF,
          color: on ? WIDGET_COLORS.SUCCESS : WIDGET_COLORS.NEUTRAL,
        });
      }
      items.push({
        label: text('Alerts', 'Alertes', 'Warnungen', 'Alertas'),
        icon: 'alert-triangle',
        value: alerts,
        color: alerts > 0 ? WIDGET_COLORS.WARNING : WIDGET_COLORS.SUCCESS,
      });
      components.push({ type: 'status', items });

      if (outs.has(OUT_LIGHTING)) {
        const lighting = service.outputFeature(poolId, OUT_LIGHTING);
        const lit = isOutputOn(outs.get(OUT_LIGHTING));
        components.push({
          type: 'button',
          label: lit
            ? text('Lights off', 'Éteindre', 'Licht aus', 'Apagar luz')
            : text('Lights on', 'Allumer', 'Licht an', 'Encender luz'),
          icon: 'sun',
          style: 'secondary',
          device_feature: lighting,
          value: lit ? 0 : 1,
        });
      }
      components.push({
        type: 'button',
        label: text('Refresh', 'Rafraîchir', 'Aktualisieren', 'Actualizar'),
        icon: 'refresh-cw',
        style: 'secondary',
        action: { key: ACTIONS.REFRESH, params: { device: settings.pool } },
      });
      // Klereo moves slowly (10 min): a short TTL would only re-read the cache.
      return { ttl_seconds: 300, components };
    },

    async action(service, { actionKey, params }) {
      logger.info(`onWidgetAction <- ${POOL_STATUS_WIDGET}.${actionKey}`);
      if (actionKey === ACTIONS.REFRESH) {
        const poolId = await service.resolvePool(params.device);
        await service.refresh(poolId); // 60 s cooldown: a button cannot hammer Klereo
        return text(
          'Pool refreshed',
          'Piscine rafraîchie',
          'Pool aktualisiert',
          'Piscina actualizada',
        );
      }
      throw new Error(`Unknown widget action: ${actionKey}`);
    },
  },
};

/** Ask the core to re-pull every widget now (config change, reconnection). */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
