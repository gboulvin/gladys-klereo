// -----------------------------------------------------------------------------
// Scene actions: operations a scene author places in a scene, declared in the
// manifest `scene_actions` and registered by index.js with
// `gladys.onSceneAction(key, ...)`. Each handler gets the RESOLVED fields and
// returns the declared scalar `outputs`. Throwing fails this action only.
//
// Scene TRIGGERS are fired by the pool service (see src/pool.js,
// `alert_raised`). Never fire one as a consequence of a received action.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';

const logger = createLogger({ name: 'scenes' });

export const SCENE_ACTIONS = {
  // Switch one output of a pool (lighting, filtration, heating, auxiliaries).
  async set_output(service, { fields }) {
    logger.info(`Scene action set_output <- ${fields.device} out ${fields.output}`);
    const poolId = await service.resolvePool(fields.device);
    await service.setOutput(poolId, Number(fields.output), fields.state === 'on');
    return { applied: true };
  },

  // Read the pool now (within the 60 s cooldown the cached values are used).
  async refresh_pool(service, { fields }) {
    logger.info(`Scene action refresh_pool <- ${fields.device}`);
    const poolId = await service.resolvePool(fields.device);
    const details = await service.refresh(poolId);
    return { probes: (details.probes ?? []).length };
  },
};
