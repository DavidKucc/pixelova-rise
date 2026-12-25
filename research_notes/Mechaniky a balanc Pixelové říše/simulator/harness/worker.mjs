import { parentPort } from 'node:worker_threads';
import { fight, breakeven } from './sim.mjs';
parentPort.on('message', j => { let r; try { r = j.be ? { be: breakeven({ ...j.spec, seed: j.seed }, j.lo, j.hi) } : fight({ ...j.spec, seed: j.seed }); } catch (e) { r = { err: e.stack }; } parentPort.postMessage({ id: j.id, r }); });
