// Pohled na mapu: posun, přiblížení a přepočet mezi obrazovkou a políčky.
// Oddíl na souřadnici 5 stojí uprostřed políčka 5, na mapě je to tedy 5,5.
import { N } from '../sim/config.js';

export const view = { x: 0, y: 0, cell: 12, width: 1, height: 1, ratio: 1 };
let wanted = 12, anchor = null, flight = null;
export const MAX_CELL = 34;

export const toScreen = (x, y) => [(x + 0.5 - view.x) * view.cell, (y + 0.5 - view.y) * view.cell];
export const toMap = (px, py) => ({ x: px / view.cell + view.x - 0.5, y: py / view.cell + view.y - 0.5 });
const minCell = () => Math.max(2.5, Math.min(view.width, view.height) / (N + 14));
export const onScreen = (x, y, room = 6) => x > view.x - room && y > view.y - room && x < view.x + view.width / view.cell + room && y < view.y + view.height / view.cell + room;

export function resize(width, height, ratio) {
    const cx = view.x + view.width / view.cell / 2, cy = view.y + view.height / view.cell / 2;
    Object.assign(view, { width, height, ratio });
    view.x = cx - width / view.cell / 2; view.y = cy - height / view.cell / 2;
    clamp();
}

function clamp() {
    const w = view.width / view.cell, h = view.height / view.cell, room = 10;
    view.x = w > N + 2 * room ? (N - w) / 2 : Math.max(-room, Math.min(N + room - w, view.x));
    view.y = h > N + 2 * room ? (N - h) / 2 : Math.max(-room, Math.min(N + room * 2 - h, view.y));
}

export function panBy(dx, dy) { flight = null; view.x += dx; view.y += dy; clamp(); }
export function zoomAt(px, py, factor) {
    flight = null;
    wanted = Math.max(minCell(), Math.min(MAX_CELL * view.ratio, wanted * factor));
    anchor = { px, py, ...toMap(px, py) };
}
export function lookAt(x, y, cell = null, isInstant = false) {
    if (cell) wanted = Math.max(minCell(), Math.min(MAX_CELL * view.ratio, cell * view.ratio));
    anchor = null;
    flight = { x: x + 0.5, y: y + 0.5 };
    if (!isInstant) return;
    view.cell = wanted;
    view.x = flight.x - view.width / view.cell / 2; view.y = flight.y - view.height / view.cell / 2;
    flight = null;
    clamp();
}

export function updateCamera(dt) {
    const k = 1 - Math.exp(-dt * 13);
    if (Math.abs(view.cell - wanted) > 0.004) {
        const cx = view.width / 2, cy = view.height / 2, at = anchor || { px: cx, py: cy, ...toMap(cx, cy) };
        view.cell += (wanted - view.cell) * k;
        view.x = at.x + 0.5 - at.px / view.cell; view.y = at.y + 0.5 - at.py / view.cell;
        clamp();
    }
    if (flight) {
        const tx = flight.x - view.width / view.cell / 2, ty = flight.y - view.height / view.cell / 2, f = 1 - Math.exp(-dt * 7);
        view.x += (tx - view.x) * f; view.y += (ty - view.y) * f;
        const before = [view.x, view.y];
        clamp();
        if (Math.hypot(tx - view.x, ty - view.y) < 0.1 || (before[0] !== view.x && before[1] !== view.y)) flight = null;
    }
}
