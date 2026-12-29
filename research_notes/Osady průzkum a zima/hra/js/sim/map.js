// Mapa: krajina, země hráčů a oddíly na políčkách. Jak krajina vzniká, je v generate.js.
import { N } from './config.js';

export { N };
export const MEADOW = 0, FOREST = 1, WATER = 2, ROCK = 3, ORE = 4, FORD = 5;
export const terrain = new Uint8Array(N * N);
export const solid = new Uint8Array(N * N);      // 1 = tudy se teď nedá projít (skála, v létě i voda)
export const land = new Uint8Array(N * N);       // čí je země: 0 nikoho, jinak hráč + 1
export const linked = new Uint8Array(N * N);     // 1 = je spojená s hradem
export const squadAt = new Int32Array(N * N);    // -1 nebo pořadí oddílu v S.squads
export let openCells = 1;                        // kolik políček se počítá do podílu země

export const inside = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
export const cell = (v) => v < 0 ? 0 : v > N - 1 ? N - 1 : Math.round(v);
export const at = (x, y) => cell(y) * N + cell(x);
export const isGround = (t) => t !== WATER && t !== ROCK;
export function countGround() { openCells = 0; for (let i = 0; i < N * N; i++) if (isGround(terrain[i])) openCells++; }

/** Zamrzlá voda se dá přejít, tekoucí ne. */
export function freeze(isWinter) {
    for (let i = 0; i < N * N; i++) solid[i] = terrain[i] === ROCK || (terrain[i] === WATER && !isWinter) ? 1 : 0;
}
