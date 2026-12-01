// -----------------------------------------------------------------------------
// Pool service: turns the Klereo Connect pools of the account into Gladys
// devices (one device per pool), keeps their states fresh and fires the scene
// triggers.
//
//   - probes (temperatures, pH, redox, pressure) -> read-only sensor features;
//   - outputs (lighting, filtration, heating, auxiliaries) -> switch features.
//
// The external id of a pool device is built from `idSystem`, the unique id
// Klereo gives the pool: never from its nickname.
// -----------------------------------------------------------------------------

import {
  createLogger,
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
  DEVICE_POLL_FREQUENCIES,
} from '@gladysassistant/integration-sdk';
import { KlereoApi } from './klereo/api.js';
import { text } from './i18n.js';

const logger = createLogger({ name: 'pool' });

export const DEVICE_TYPE = 'pool';
export const ALERT_RAISED_TRIGGER = 'alert_raised';

// Two reads of the same pool closer than this return the cached details: a
// button or a scene cannot hammer the Klereo account.
const REFRESH_COOLDOWN_MS = 60_000;

// Klereo marks a disabled / unknown value with these sentinels.
const SENTINELS = new Set([-2000, -1000]);

// Probe types (GetPoolDetails `probes[].type`) this integration exposes.
const PROBE_SPECS = {
  0: {
    name: 'Technical room temperature',
    category: DEVICE_FEATURE_CATEGORIES.TEMPERATURE_SENSOR,
    type: DEVICE_FEATURE_TYPES.SENSOR.DECIMAL,
    unit: DEVICE_FEATURE_UNITS.CELSIUS,
    min: -30,
    max: 100,
  },
  1: {
    name: 'Air temperature',
    category: DEVICE_FEATURE_CATEGORIES.TEMPERATURE_SENSOR,
    type: DEVICE_FEATURE_TYPES.SENSOR.DECIMAL,
    unit: DEVICE_FEATURE_UNITS.CELSIUS,
    min: -30,
    max: 100,
  },
  3: {
    name: 'pH',
    category: DEVICE_FEATURE_CATEGORIES.PH_SENSOR,
    type: DEVICE_FEATURE_TYPES.PH_SENSOR.DECIMAL,
    unit: DEVICE_FEATURE_UNITS.PH,
    min: 0,
    max: 14,
  },
  4: {
    name: 'Redox',
    category: DEVICE_FEATURE_CATEGORIES.ORP_SENSOR,
    type: DEVICE_FEATURE_TYPES.ORP_SENSOR.DECIMAL,
    unit: DEVICE_FEATURE_UNITS.MILLI_VOLT,
    min: 0,
    max: 1500,
  },
  5: {
    name: 'Water temperature',
    category: DEVICE_FEATURE_CATEGORIES.TEMPERATURE_SENSOR,
    type: DEVICE_FEATURE_TYPES.SENSOR.DECIMAL,
    unit: DEVICE_FEATURE_UNITS.CELSIUS,
    min: -30,
    max: 100,
  },
  6: {
    name: 'Filter pressure',
    category: DEVICE_FEATURE_CATEGORIES.PRESSURE_SENSOR,
    type: DEVICE_FEATURE_TYPES.SENSOR.DECIMAL,
    unit: DEVICE_FEATURE_UNITS.MILLIBAR,
    min: 0,
    max: 5000,
  },
};
export const WATER_TEMPERATURE_PROBE_TYPE = 5;

// Fixed output indexes of every Klereo installation.
export const OUTPUT_NAMES = {
  0: 'Lighting',
  1: 'Filtration',
  2: 'pH corrector',
  3: 'Disinfectant',
  4: 'Heating',
  5: 'Auxiliary 1',
  6: 'Auxiliary 2',
  7: 'Auxiliary 3',
  8: 'Flocculant',
  9: 'Auxiliary 4',
  10: 'Auxiliary 5',
  11: 'Auxiliary 6',
  12: 'Auxiliary 7',
  13: 'Auxiliary 8',
  14: 'Auxiliary 9',
  15: 'Hybrid disinfectant',
};
export const OUT_LIGHTING = 0;
export const OUT_FILTRATION = 1;
export const OUT_HEATING = 4;
// Klereo refuses a command on these below a professional account: read-only here.
const READ_ONLY_OUTPUTS = new Set([2, 3, 8, 15]);

// Output command modes (SetOut.php `newMode` / `newState`).
const MODE_MANUAL = 0;
const MODE_AUTO_HEATING = 1; // output 4 carries the KlereoTherm mode: 1 = auto
const STATE_OFF = 0;
const STATE_ON = 1;
const STATE_AUTO = 2;

const probeKey = (index) => `probe-${index}`;
const outputKey = (index) => `out-${index}`;

const isUsable = (value) => Number.isFinite(value) && !SENTINELS.has(value);

export class PoolService {
  /**
   * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
   * @param {{ createApi?: (credentials: {login: string, password: string}) => any, now?: () => number }} [options]
   */
  constructor(
    gladys,
    { createApi = (credentials) => new KlereoApi(credentials), now = Date.now } = {},
  ) {
    this.gladys = gladys;
    this.createApi = createApi;
    this.now = now;
    this.api = null;
    this.pollFrequencyMs = 0;
    this.pools = new Map(); // idSystem -> { name, details, fetchedAt }
    this.poolByDevice = new Map(); // device external_id -> idSystem
    this.seenAlerts = new Map(); // idSystem -> Set of alert keys
    this.lastPolls = new Map(); // device external_id -> timestamp
  }

  configure(config) {
    this.pollFrequencyMs = config.poll_frequency * 1000;
    const configured = Boolean(config.login && config.password);
    const changed = this.credentialsKey !== `${config.login}\n${config.password}`;
    if (!configured) {
      this.api = null;
      this.credentialsKey = null;
    } else if (changed || !this.api) {
      this.api = this.createApi({ login: config.login, password: config.password });
      this.credentialsKey = `${config.login}\n${config.password}`;
    }
  }

  get isConfigured() {
    return this.api !== null;
  }

  externalIds(poolId) {
    return this.gladys.externalIds(DEVICE_TYPE, poolId);
  }

  featureId(poolId, key) {
    return this.externalIds(poolId).feature(key);
  }

  /** Account login check: the number of pools Klereo returns. */
  async countPools() {
    this.#requireApi();
    return (await this.api.getPools()).length;
  }

  #requireApi() {
    if (!this.api) {
      throw new Error('Klereo login and password are not configured');
    }
  }

  /** Discovery payload: one device per pool of the account. */
  async discover() {
    this.#requireApi();
    const devices = [];
    for (const pool of await this.api.getPools()) {
      const poolId = String(pool.idSystem);
      const details = await this.api.getPoolDetails(poolId);
      const name = pool.poolNickname || `Klereo ${poolId}`;
      this.#remember(poolId, name, details);
      devices.push(this.buildDevice(poolId, name, details));
    }
    return devices;
  }

  #remember(poolId, name, details) {
    this.pools.set(poolId, { name, details, fetchedAt: this.now() });
    this.poolByDevice.set(this.externalIds(poolId).device, poolId);
  }

  buildDevice(poolId, name, details) {
    const ids = this.externalIds(poolId);
    const features = [];
    for (const probe of details.probes ?? []) {
      const spec = PROBE_SPECS[probe.type];
      if (!spec) {
        continue;
      }
      features.push({
        name: spec.name,
        external_id: ids.feature(probeKey(probe.index)),
        category: spec.category,
        type: spec.type,
        unit: spec.unit,
        min: spec.min,
        max: spec.max,
        read_only: true,
        has_feedback: false,
        keep_history: true,
      });
    }
    for (const out of details.outs ?? []) {
      features.push({
        name: OUTPUT_NAMES[out.index] ?? `Output ${out.index}`,
        external_id: ids.feature(outputKey(out.index)),
        category: DEVICE_FEATURE_CATEGORIES.SWITCH,
        type: DEVICE_FEATURE_TYPES.SWITCH.BINARY,
        min: 0,
        max: 1,
        read_only: READ_ONLY_OUTPUTS.has(out.index),
        has_feedback: true,
        keep_history: true,
      });
    }
    return {
      name,
      external_id: ids.device,
      should_poll: true,
      // Gladys polls once a minute at most; the real pace is applied in poll().
      poll_frequency: DEVICE_POLL_FREQUENCIES.EVERY_MINUTES,
      features,
    };
  }

  /** The Klereo pool id behind a device external_id, or undefined. */
  poolIdOf(deviceExternalId) {
    return this.poolByDevice.get(deviceExternalId);
  }

  /** Resolve a device external_id, discovering the pools again after a restart. */
  async resolvePool(deviceExternalId) {
    if (!this.poolByDevice.has(deviceExternalId) && this.api) {
      await this.discover();
    }
    const poolId = this.poolByDevice.get(deviceExternalId);
    if (!poolId) {
      throw new Error(`Unknown pool device ${deviceExternalId}`);
    }
    return poolId;
  }

  /**
   * Read a pool, publish its states and fire the scene triggers. Within the
   * cooldown the cached details are returned and Klereo is not called.
   */
  async refresh(poolId, { force = false } = {}) {
    this.#requireApi();
    const cached = this.pools.get(poolId);
    if (!force && cached && this.now() - cached.fetchedAt < REFRESH_COOLDOWN_MS) {
      return cached.details;
    }
    const details = await this.api.getPoolDetails(poolId);
    this.#remember(poolId, cached?.name ?? `Klereo ${poolId}`, details);
    await this.#publishStates(poolId, details);
    await this.#fireAlerts(poolId, details);
    return details;
  }

  async #publishStates(poolId, details) {
    const states = [];
    for (const probe of details.probes ?? []) {
      const value = Number(probe.value);
      if (PROBE_SPECS[probe.type] && probe.value !== null && isUsable(value)) {
        states.push({
          device_feature_external_id: this.featureId(poolId, probeKey(probe.index)),
          state: value,
        });
      }
    }
    for (const out of details.outs ?? []) {
      states.push({
        device_feature_external_id: this.featureId(poolId, outputKey(out.index)),
        state: isOutputOn(out) ? 1 : 0,
      });
    }
    if (states.length > 0) {
      await this.gladys.publishChangedStates(states, { heartbeat: 30 * 60 * 1000 });
    }
  }

  // One event per NEW alert. The first read of a pool only records the alerts
  // already active, so a restart does not replay them to the scenes.
  async #fireAlerts(poolId, details) {
    const current = new Map();
    for (const alert of details.alerts ?? []) {
      if (alert && alert.code !== undefined) {
        current.set(`${alert.code}:${alert.index ?? ''}:${alert.param ?? ''}`, alert);
      }
    }
    const previous = this.seenAlerts.get(poolId);
    this.seenAlerts.set(poolId, new Set(current.keys()));
    if (!previous) {
      return;
    }
    const name = this.pools.get(poolId)?.name ?? poolId;
    for (const [key, alert] of current) {
      if (previous.has(key)) {
        continue;
      }
      try {
        await this.gladys.publishSceneEvent(ALERT_RAISED_TRIGGER, {
          device: this.externalIds(poolId).device,
          code: String(alert.code),
          pool_name: name,
        });
      } catch (err) {
        logger.error('Could not fire the alert_raised trigger', err);
      }
    }
  }

  /** `onPoll` handler: reads the pool at the refresh interval of the config. */
  async poll(device) {
    const poolId = await this.resolvePool(device.external_id);
    const last = this.lastPolls.get(device.external_id);
    const tolerance = DEVICE_POLL_FREQUENCIES.EVERY_MINUTES / 2;
    if (last !== undefined && this.now() - last < this.pollFrequencyMs - tolerance) {
      return false;
    }
    await this.refresh(poolId, { force: true });
    this.lastPolls.set(device.external_id, this.now());
    return true;
  }

  /** Switch an output on or off, and publish its confirmed state. */
  async setOutput(poolId, outIdx, on) {
    this.#requireApi();
    if (READ_ONLY_OUTPUTS.has(outIdx)) {
      throw new Error(`Output ${outIdx} cannot be controlled with this account level`);
    }
    // Heating (output 4) carries the KlereoTherm mode in newMode: "auto" to run.
    const [mode, state] =
      outIdx === OUT_HEATING && on
        ? [MODE_AUTO_HEATING, STATE_AUTO]
        : [MODE_MANUAL, on ? STATE_ON : STATE_OFF];
    await this.api.setOutput(poolId, outIdx, mode, state);
    await this.gladys.publishState(this.featureId(poolId, outputKey(outIdx)), on ? 1 : 0);
    // The cached details are stale now: the next read must go to Klereo.
    const cached = this.pools.get(poolId);
    if (cached) {
      cached.fetchedAt = 0;
    }
  }

  /** `onSetValue` handler for the output switches. */
  async setValue(device, feature, value) {
    const poolId = await this.resolvePool(device.external_id);
    const match = /:out-(\d+)$/.exec(feature.external_id);
    if (!match) {
      throw new Error(`Feature ${feature.external_id} is read-only`);
    }
    await this.setOutput(poolId, Number(match[1]), value === 1);
  }

  // --- Widget / message helpers ---------------------------------------------

  waterTemperatureFeature(poolId, details) {
    const probe = (details.probes ?? []).find((p) => p.type === WATER_TEMPERATURE_PROBE_TYPE);
    return probe ? this.featureId(poolId, probeKey(probe.index)) : undefined;
  }

  probeFeatures(poolId, details, type) {
    return (details.probes ?? [])
      .filter((p) => p.type === type)
      .map((p) => this.featureId(poolId, probeKey(p.index)));
  }

  outputFeature(poolId, outIdx) {
    return this.featureId(poolId, outputKey(outIdx));
  }
}

/** An output runs when its real status is 1 (status 2 = "auto", real tells). */
export function isOutputOn(out) {
  return (out.realStatus ?? out.real_status ?? out.status) === 1;
}

export const MESSAGES = {
  notConfigured: text(
    'Enter your Klereo Connect login and password first.',
    "Renseignez d'abord votre identifiant et votre mot de passe Klereo Connect.",
    'Geben Sie zuerst Ihre Klereo-Connect-Zugangsdaten ein.',
    'Introduzca primero su usuario y contraseña de Klereo Connect.',
  ),
};
