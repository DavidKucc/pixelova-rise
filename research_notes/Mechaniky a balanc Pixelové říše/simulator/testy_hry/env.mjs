// Spustí skutečné moduly hry v Node: prohlížeč a Firebase nahradí atrapy, čas řídí test.
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
registerHooks({
  resolve(s, c, n) { return s.startsWith('https://') ? { url: 'stub:fb', shortCircuit: true } : n(s, c); },
  load(u, c, n) { return u === 'stub:fb' ? { format: 'module', shortCircuit: true, source: ['initializeApp','getDatabase','ref','set','push','onValue','onDisconnect','remove','onChildAdded','update','get','goOffline','serverTimestamp','getAnalytics'].map(x => `export const ${x} = () => Promise.resolve();`).join('\n') } : n(u, c); } });
const mk = () => { const f = function () {}; const store = {}; return new Proxy(f, { get(t, k) { if (k === Symbol.toPrimitive) return () => 0; if (k === 'then') return undefined; if (k === Symbol.iterator) return function* () {}; if (k in store) return store[k]; if (k === 'data') return store[k] = new Uint8ClampedArray(400 * 400 * 4); if (k === 'length' || k === 'clientWidth' || k === 'clientHeight') return 0; if (k === 'value') return 50; return store[k] = mk(); }, set(t, k, v) { store[k] = v; return true; }, apply: () => mk(), construct: () => mk() }); };
export const logs = [];
globalThis.window = globalThis; globalThis.addEventListener = () => {};
const els = {}; const el = id => els[id] ??= mk();
globalThis.document = { getElementById: el, createElement: () => mk(), querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, body: mk() };
globalThis.ImageData = class { constructor(a, b) { this.data = new Uint8ClampedArray(a * b * 4); } };
globalThis.OffscreenCanvas = class { getContext() { return mk(); } }; globalThis.ResizeObserver = class { observe() {} };
globalThis.requestAnimationFrame = () => 0; globalThis.confirm = () => true; globalThis.showScreen = () => {};
const realSetTimeout = setTimeout; globalThis.setTimeout = (f, t) => realSetTimeout(() => {}, 0); export const timers = []; globalThis.setInterval = (f, ms) => { timers.push({ f, ms, next: ms }); return timers.length; }; globalThis.clearInterval = () => {};
let now = 1e6; performance.now = () => now;
console.log = () => {}; console.warn = () => {};
export const print = (...a) => process.stdout.write(a.join(' ') + '\n');
export function seedRandom(seed) { let a = (seed * 2654435761) >>> 0; Math.random = () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export async function load(ver) {
  const root = ver === '235' ? path.resolve('pred') : (process.env.HRA || 'C:/moje gamesa');
  const imp = f => import(pathToFileURL(root + '/js/modules/' + f + '.js').href + '?v=' + ver);
  seedRandom(7);
  const g = await imp('game'), C = await imp('config'), G = await imp('grid'), A = await imp('armies'), U = await imp('utils'), AI = await imp('ai'), { gameState } = await imp('state');
  // Čistá mapa bez náhodných budov a terénu, nebo skutečná generovaná
  async function start({ empty = false, ai: hraje = false, seed = 1, players = { local_player: { name: 'Já' }, ai_1: { name: 'AI' } } } = {}) {
    seedRandom(seed); gameState.workers = [];
    let done; g.initGame(true, 'local_player', null, players).then(() => done = true); await null;
    // Od v239 jede příjem i rozhodování AI uvnitř kroku hry. V testech pravidel ať stojí, zápasy si je zapnou (ai: true).
    if (!hraje) for (const p of Object.values(gameState.players)) { p.type = 'human'; if (empty) p.income = 0; }
    if (empty) { const bases = [...gameState.structures.values()].filter(s => s.type.includes('base')); G.resetGrid(); A.resetArmies(); gameState.structures.clear(); if (gameState.guards) { gameState.guards.posts = []; (await imp("guards")).removeFallenGuards(); } for (const b of bases) U.createStructure('base', b.x, b.y, b.w, b.h, b.data, b.ownerId, b.id); if (fs.existsSync(root + '/js/modules/paths.js')) (await imp('paths')).preparePaths(); } // jinak by na prázdné mapě zůstaly v hledání cest hřebeny té původní
  }
  const me = () => gameState.players.local_player, ai = () => gameState.players.ai_1;
  let n = 0;
  const army = (pid, x, y, units, tx = x, ty = y) => { const e = { id: 'exp_t_' + (++n), startX: x, startY: y, targetX: tx, targetY: ty, unitsLeft: units, initialUnits: units, x, y, progress: 0, startTime: 0, duration: 1, isHolding: tx === x && ty === y, arrived: false }; gameState.players[pid].activeExpeditions.push(e); return e; };
  const run = (sec, cb, fps = 30) => { const k = Math.round(sec * fps); for (let i = 0; i < k; i++) { now += 1000 / fps; g.physicsLoop(now); if (cb && cb(i / fps) === false) return i / fps; } return sec; };
  g.physicsLoop(now);
  return { g, C, G, A, U, AI, gameState, start, me, ai, army, run };
}
