// -----------------------------------------------------------------------------
// Klereo Connect cloud client.
//
// Klereo publishes no open API: this client speaks the same HTTP protocol as
// the Klereo Connect web app and the community plugins (Jeedom, Home
// Assistant). Every call is a form POST/GET on https://connect.klereo.fr/php,
// authenticated by a JWT obtained with the login and the SHA-1 of the password.
//
// Klereo refreshes its data every 10 minutes server-side and warns that faster
// pollers can be banned: never poll faster (see MIN_POLL_SECONDS in config.js).
// Never log the password, its hash or the token.
// -----------------------------------------------------------------------------

import { createHash } from 'node:crypto';

export const API_BASE = 'https://connect.klereo.fr/php';
const API_VERSION = '393-J';
const TIMEOUT_MS = 10_000;

// Output command status (CommandStatus.php): the command is queued, running, then done.
const COMMAND_OK = 9;
const COMMAND_IN_FLIGHT = new Set([0, 1]);
const COMMAND_POLL_ATTEMPTS = 10;
const COMMAND_POLL_INTERVAL_MS = 500;

export class KlereoApiError extends Error {}
export class KlereoAuthError extends KlereoApiError {}

export function hashPassword(password) {
  return createHash('sha1').update(String(password), 'utf8').digest('hex');
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export class KlereoApi {
  /**
   * @param {{ login: string, password: string }} credentials
   * @param {{ fetch?: typeof fetch, pollIntervalMs?: number }} [options] injectable for tests
   */
  constructor({ login, password }, { fetch: fetchImpl = globalThis.fetch, pollIntervalMs } = {}) {
    this.login = login;
    this.passwordHash = hashPassword(password);
    this.fetch = fetchImpl;
    this.pollIntervalMs = pollIntervalMs ?? COMMAND_POLL_INTERVAL_MS;
    this.token = null;
  }

  async #send(method, endpoint, form, token) {
    const headers = { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    let response;
    try {
      response = await this.fetch(`${API_BASE}/${endpoint}`, {
        method,
        headers,
        body: method === 'POST' ? new URLSearchParams(form ?? {}).toString() : undefined,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (err) {
      throw new KlereoApiError(`Klereo is unreachable (${err.message})`);
    }
    if (response.status === 401 || response.status === 403) {
      throw new KlereoAuthError(`Klereo refused the request: HTTP ${response.status}`);
    }
    if (!response.ok) {
      throw new KlereoApiError(`Klereo answered HTTP ${response.status}`);
    }
    let data;
    try {
      data = JSON.parse(await response.text());
    } catch {
      throw new KlereoApiError('Klereo answered something that is not JSON');
    }
    return data;
  }

  async authenticate() {
    const data = await this.#send('POST', 'GetJWT.php', {
      login: this.login,
      password: this.passwordHash,
      version: API_VERSION,
    });
    const token = data?.jwt ?? data?.token;
    if (!token) {
      // Klereo refuses inside an HTTP 200 with `status: "error"`.
      throw new KlereoAuthError(`Klereo refused the login: ${data?.detail ?? 'no token returned'}`);
    }
    this.token = token;
  }

  // Authenticated call: log in on demand, and once more when the token expired.
  async #call(method, endpoint, form) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      if (!this.token) {
        await this.authenticate();
      }
      try {
        const data = await this.#send(method, endpoint, form, this.token);
        if (data?.status === 'error') {
          throw new KlereoApiError(`Klereo refused ${endpoint}: ${data.detail ?? 'no detail'}`);
        }
        return data;
      } catch (err) {
        if (err instanceof KlereoAuthError && attempt === 0) {
          this.token = null;
          continue;
        }
        throw err;
      }
    }
    throw new KlereoAuthError('Klereo refused the credentials');
  }

  /** The pools of the account: `[{ idSystem, poolNickname }]`. */
  async getPools() {
    const data = await this.#call('GET', 'GetIndex.php');
    const list = Array.isArray(data) ? data : (data?.response ?? data?.list_systems ?? []);
    return Array.isArray(list) ? list : [];
  }

  /** Probes, outputs and alerts of one pool. */
  async getPoolDetails(poolId) {
    const data = await this.#call('POST', 'GetPoolDetails.php', { poolID: poolId });
    const details = data?.response;
    const entry = Array.isArray(details) ? details[0] : details;
    if (!entry || typeof entry !== 'object') {
      throw new KlereoApiError('Klereo sent no detail for this pool');
    }
    return entry;
  }

  /**
   * Queue an output command and wait for Klereo to confirm it. Resolves `true`
   * when confirmed, throws when refused or still unconfirmed.
   */
  async setOutput(poolId, outIdx, mode, state) {
    const queued = await this.#call('POST', 'SetOut.php', {
      poolID: poolId,
      outIdx,
      newMode: mode,
      newState: state,
      comMode: 1,
    });
    const cmdId = commandId(queued);
    if (cmdId === undefined) {
      throw new KlereoApiError('Klereo gave no command id, the outcome cannot be verified');
    }
    for (let attempt = 0; attempt < COMMAND_POLL_ATTEMPTS; attempt += 1) {
      if (attempt > 0) {
        await sleep(this.pollIntervalMs);
      }
      const result = await this.#call('POST', 'CommandStatus.php', { cmdID: cmdId, comMode: 1 });
      const status = commandStatus(result, cmdId);
      if (status === COMMAND_OK) {
        return true;
      }
      if (!COMMAND_IN_FLIGHT.has(status)) {
        throw new KlereoApiError(`Klereo rejected the command (status ${status})`);
      }
    }
    throw new KlereoApiError('Klereo did not confirm the command in time');
  }
}

function firstEntry(result) {
  const response = result?.response;
  return Array.isArray(response) ? response[0] : response;
}

function commandId(result) {
  const entry = firstEntry(result);
  return entry?.cmdID ?? entry?.cmdId;
}

function commandStatus(result, cmdId) {
  const response = result?.response;
  const list = Array.isArray(response) ? response : [response];
  const own = list.find((entry) => entry && typeof entry === 'object' && entry.cmdID === cmdId);
  const entry = own ?? list[0];
  return typeof entry === 'number' ? entry : entry?.status;
}
