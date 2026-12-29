// Celý stav zápasu. Hra ho mění po krocích, obrazovka ho jen čte.
import { KINDS, TOWN_LEVELS } from './config.js';

export const S = {
    time: 0, over: null, seed: 1, isEndless: false, // bez limitu rozhodují jen hrady
    winter: false, year: 1, untilChange: 0,
    players: [],  // { id, name, color, isAI, out, beatenBy, people, wood, iron, land, share, income, queue, rally, holds }
    towns: [],    // hrad i osady: { id, owner (-1 = opuštěná), x, y, reach, isCastle, isHungry, fort, militia, linked, land, soil, cuts, takenAt, ... }
    squads: [],   // oddíly; inTown = číslo osady, ve které jsou schovaní jako posádka
    wagons: [],   // osadníci na cestě a na staveništi
    finds: [],    // nálezy, které ještě nikdo nesebral
    region: '', homes: [], places: [], // jaký je to kraj, kde stojí hrady a vzácná místa: { kind, x, y, owner }
    treasure: null, oldTreasures: [], // ohlášený poklad: { x, y, isOpen, digger, dug }
    shots: [],    // výstřely jen pro kreslení { x, y, tx, ty, at }
    events: []    // co se stalo, čte obrazovka: { kind, owner, x, y, text }
};

let nextId = 1;
export const newId = () => nextId++;

// Vlastní náhoda, ať zápas ze stejného čísla dopadne vždycky stejně
let seedState = 1;
export function setSeed(seed) { seedState = (seed * 2654435761) >>> 0 || 1; nextId = 1; }
export function random() {
    seedState = (seedState + 0x6D2B79F5) | 0;
    let t = Math.imul(seedState ^ (seedState >>> 15), 1 | seedState);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function say(kind, owner, x, y, text, more) { S.events.push({ kind, owner, x, y, text, at: S.time, ...more }); }

export const castleOf = (player) => S.towns.find(t => t.isCastle && t.owner === player);
export const townsOf = (player) => S.towns.filter(t => t.owner === player);
export const squadsOf = (player) => S.squads.filter(q => q.owner === player);
export const soldiersOf = (player) => squadsOf(player).reduce((sum, q) => sum + q.units, 0);
export const byId = (list, id) => list.find(item => item.id === id);
export const isSoldier = (squad) => squad.kind !== 'scout';
export const fullSize = (squad) => KINDS[squad.kind].size;
export const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Velikost osady: 0 tábor, 1 vesnice, 2 městečko. */
export const levelOf = (town) => town.isCastle ? 2 : town.reach < TOWN_LEVELS[0] ? 0 : town.reach < TOWN_LEVELS[1] ? 1 : 2;
