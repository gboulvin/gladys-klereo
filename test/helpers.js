import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { normalizeConfig } from '../src/config.js';
import { PoolService } from '../src/pool.js';

export const POOL_ID = '4242';

export const baseDetails = () => ({
  probes: [
    { index: 0, type: 5, value: 27.5 },
    { index: 1, type: 3, value: 7.2 },
    { index: 2, type: 4, value: 720 },
    { index: 3, type: 6, value: -1000 },
    { index: 4, type: 99, value: 1 },
  ],
  outs: [
    { index: 0, status: 0 },
    { index: 1, status: 2, realStatus: 1 },
    { index: 2, status: 2, realStatus: 0 },
    { index: 4, status: 0 },
  ],
  alerts: [],
});

/** In-memory Klereo: the API calls are recorded, the details mutable. */
export function fakeKlereo() {
  const api = {
    details: baseDetails(),
    calls: [],
    async getPools() {
      api.calls.push(['getPools']);
      return [{ idSystem: Number(POOL_ID), poolNickname: 'Ma piscine' }];
    },
    async getPoolDetails(poolId) {
      api.calls.push(['getPoolDetails', poolId]);
      return structuredClone(api.details);
    },
    async setOutput(poolId, outIdx, mode, state) {
      api.calls.push(['setOutput', poolId, outIdx, mode, state]);
      return true;
    },
  };
  return api;
}

export function setup(overrides = {}) {
  const gladys = createFakeGladys();
  const api = fakeKlereo();
  let clock = 1_000_000;
  const service = new PoolService(gladys, { createApi: () => api, now: () => clock });
  const config = normalizeConfig({ login: 'me', password: 'secret', ...overrides });
  service.configure(config);
  return {
    gladys,
    api,
    service,
    config,
    advance: (ms) => {
      clock += ms;
    },
  };
}
