// -----------------------------------------------------------------------------
// Integration configuration, filled in by the user from the manifest
// `config_schema`. The SDK fetches it (`gladys.getConfig()`) and notifies every
// change (`gladys.onConfigUpdated()`); this module only normalizes it.
// -----------------------------------------------------------------------------

// Klereo refreshes its data every 10 minutes and warns that faster pollers can
// be banned (the ban would hit the user's own account): 600 s is a hard floor.
export const MIN_POLL_SECONDS = 600;
export const MAX_POLL_SECONDS = 3600;

// Defaults: they MUST stay consistent with the `default` values declared in the
// `config_schema` of the manifest.
export const DEFAULT_CONFIG = {
  poll_frequency: MIN_POLL_SECONDS,
};

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const requested = Number(raw.poll_frequency ?? DEFAULT_CONFIG.poll_frequency);
  const frequency = Number.isFinite(requested) ? requested : DEFAULT_CONFIG.poll_frequency;
  return {
    ...DEFAULT_CONFIG,
    ...raw,
    login: String(raw.login ?? '').trim(),
    password: String(raw.password ?? ''),
    poll_frequency: Math.min(MAX_POLL_SECONDS, Math.max(MIN_POLL_SECONDS, frequency)),
  };
}
