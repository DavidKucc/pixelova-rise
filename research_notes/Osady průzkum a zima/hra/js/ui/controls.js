// Myš a klávesy. Levé tlačítko vybírá, pravé poroučí, kolečko přibližuje, prostřední tlačítko a šipky posouvají mapu.
import { S, isSoldier, castleOf } from '../sim/state.js';
import { N } from '../sim/map.js';
import { canSee } from '../sim/vision.js';
import { view, toMap, toScreen, panBy, zoomAt, lookAt } from '../view/camera.js';
import { bannerAt, knownTown, isEdgeArrow } from '../view/world.js';
import * as cmd from './commands.js';

const { ui } = cmd, mouse = { x: 0, y: 0, isInside: false, overPanel: false }, held = new Set();
let press = null, lastClick = { at: 0 };
export { mouse };

const under = () => {
    const q = bannerAt(mouse.x, mouse.y); if (q) return q;
    const p = toMap(mouse.x, mouse.y), thing = cmd.thingAt(p.x, p.y, ui.me, ui.isWatching);
    return thing && !thing.kind && !knownTown(thing) ? null : thing;
};

let openMenu = () => {};
export function listen(canvas, minimap, { onHelp, onPause, onSpeed, onTown }) {
    openMenu = onTown;
    const place = (e) => { mouse.x = e.clientX * view.ratio; mouse.y = e.clientY * view.ratio; mouse.isInside = true; mouse.overPanel = e.target !== canvas; };
    addEventListener('pointermove', (e) => {
        place(e);
        if (!press) return;
        const dx = mouse.x - press.x, dy = mouse.y - press.y, moved = Math.hypot(dx, dy) / view.ratio;
        if (press.button === 1) { panBy(-(mouse.x - press.lx) / view.cell, -(mouse.y - press.ly) / view.cell); press.lx = mouse.x; press.ly = mouse.y; }
        else if (press.button === 0 && moved > 6 && !ui.isFounding) ui.drag = { x0: press.x, y0: press.y, x1: mouse.x, y1: mouse.y };
        else if (press.button === 2 && moved > 16 && cmd.mySquads().length) { const a = toMap(press.x, press.y), b = toMap(mouse.x, mouse.y); ui.line = { x0: a.x, y0: a.y, x1: b.x, y1: b.y, spots: cmd.lineSpots(a.x, a.y, b.x, b.y) }; }
    });
    canvas.addEventListener('pointerdown', (e) => {
        place(e);
        if (!ui.isRunning) return;
        canvas.setPointerCapture(e.pointerId);
        document.activeElement?.blur?.();
        press = { button: e.button, x: mouse.x, y: mouse.y, lx: mouse.x, ly: mouse.y, on: under() };
        e.preventDefault();
    });
    canvas.addEventListener('pointerup', (e) => {
        place(e);
        const p = press; press = null;
        if (!p || !ui.isRunning) return;
        if (p.button === 0) leftUp(p, e); else if (p.button === 2) rightUp(e.shiftKey);
        ui.drag = null; ui.line = null;
    });
    canvas.addEventListener('pointercancel', () => { press = null; ui.drag = null; ui.line = null; });
    addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('mouseleave', () => { mouse.isInside = false; });
    canvas.addEventListener('wheel', (e) => { place(e); e.preventDefault(); if (ui.isRunning) zoomAt(mouse.x, mouse.y, Math.exp(-Math.max(-160, Math.min(160, e.deltaY)) * 0.0018)); }, { passive: false });

    // Mapka: levé tlačítko skočí, pravé tam pošle vybrané oddíly
    const jump = (e) => { const r = minimap.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * N, y = (e.clientY - r.top) / r.height * N; if (e.buttons & 2) { if (e.type === 'pointerdown') cmd.orderAt(x, y, null, e.shiftKey); } else if (e.buttons & 1) lookAt(x, y, null, true); };
    minimap.addEventListener('pointerdown', (e) => { minimap.setPointerCapture(e.pointerId); jump(e); });
    minimap.addEventListener('pointermove', (e) => { if (e.buttons & 1) jump(e); });

    addEventListener('keyup', (e) => held.delete(e.code));
    addEventListener('blur', () => { held.clear(); mouse.isInside = false; });
    addEventListener('keydown', (e) => {
        if (!ui.isRunning || e.target.tagName === 'INPUT') return;
        held.add(e.code);
        const digit = /^Digit([1-9])$/.exec(e.code)?.[1];
        if (digit) { if (e.ctrlKey || e.metaKey) cmd.saveGroup(digit); else cmd.callGroup(digit); e.preventDefault(); return; }
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const act = {
            KeyQ: () => cmd.train('spear'), KeyW: () => cmd.train('bow'), KeyE: () => cmd.train('horse'), KeyR: () => cmd.train('scout'),
            KeyB: () => cmd.startFounding(), KeyT: () => cmd.craft('fort'), KeyY: cmd.rally, KeyU: () => cmd.craft('market'), KeyI: () => cmd.craft('granary'), KeyO: () => cmd.craft('barracks'), KeyP: goToTreasure, KeyS: cmd.stop, KeyH: cmd.hold, KeyX: cmd.explore,
            Tab: cmd.nextIdle, Space: onPause, Escape: () => { if (ui.isFounding) cmd.startFounding(false); else ui.selected.clear(); }, F1: onHelp,
            Home: goHome, KeyG: goHome, KeyA: () => cmd.select(S.squads.filter(q => q.owner === ui.me && isSoldier(q) && !q.inTown)), // posádky zůstanou, kde jsou
            Minus: () => onSpeed(-1), Equal: () => onSpeed(1), NumpadAdd: () => onSpeed(1), NumpadSubtract: () => onSpeed(-1),
            Backspace: () => { if (ui.lastPlace) lookAt(ui.lastPlace.x, ui.lastPlace.y); }
        }[e.code];
        if (!act) return;
        e.preventDefault();
        if (!e.repeat || /Key[QWER]/.test(e.code)) act();
    });
}
export const goHome = () => { const c = castleOf(ui.me); if (c) lookAt(c.x, c.y); };
export const goToTreasure = () => { if (S.treasure) lookAt(S.treasure.x, S.treasure.y); else ui.say('O žádném pokladu se teď neví. Zvěst přijde se zimou.'); };

function leftUp(p, e) {
    if (ui.isFounding) { const m = toMap(mouse.x, mouse.y); cmd.aimTown(m.x, m.y, -1e9); cmd.placeTown(e.shiftKey); return; }
    if (ui.drag) {
        const { x0, y0, x1, y1 } = ui.drag, inBox = S.squads.filter(q => { if (q.owner !== ui.me || q.inTown) return false; const [x, y] = toScreen(q.x, q.y); return x > Math.min(x0, x1) - 10 && x < Math.max(x0, x1) + 10 && y > Math.min(y0, y1) - 10 && y < Math.max(y0, y1) + 10; });
        const soldiers = inBox.filter(isSoldier);
        cmd.select(soldiers.length ? soldiers : inBox, e.shiftKey);
        return;
    }
    if (isEdgeArrow(mouse.x, mouse.y)) return goToTreasure();
    const thing = under();
    const isDouble = performance.now() - lastClick.at < 350 && lastClick.thing === thing && thing?.kind;
    lastClick = { at: performance.now(), thing };
    if (!thing) { if (!e.shiftKey) ui.selected.clear(); return; }
    if (isDouble && thing.owner === ui.me) { // dvojklik: všechny stejné oddíly na obrazovce
        cmd.select(S.squads.filter(q => { if (q.owner !== ui.me || q.kind !== thing.kind || q.inTown) return false; const [x, y] = toScreen(q.x, q.y); return x > 0 && y > 0 && x < view.width && y < view.height; }));
        return;
    }
    cmd.select([thing], e.shiftKey && thing.owner === ui.me);
}

function rightUp(isQueued) {
    if (ui.isFounding) { cmd.startFounding(false); return; }
    if (ui.line) { cmd.orderLine(ui.line, isQueued); return; }
    const m = toMap(mouse.x, mouse.y), town = cmd.townAt(m.x, m.y);
    // Komu poroučet, to rozhoduje výběr: s vojáky je pravé tlačítko rozkaz, bez nich otevře nabídku vlastního hradu nebo osady
    if (town?.owner === ui.me && !ui.isWatching && !cmd.mySquads().length) return openMenu(town, mouse.x / view.ratio, mouse.y / view.ratio);
    cmd.orderAt(m.x, m.y, under(), isQueued);
}

/** Každý snímek: posun u okraje a šipkami, co je pod myší, náhled osady. */
export function updateControls(dt, now) {
    const pace = 46 * dt * Math.min(2.2, 12 * view.ratio / view.cell), edge = 7 * view.ratio;
    let dx = (held.has('ArrowRight') ? 1 : 0) - (held.has('ArrowLeft') ? 1 : 0), dy = (held.has('ArrowDown') ? 1 : 0) - (held.has('ArrowUp') ? 1 : 0);
    if (mouse.isInside && document.hasFocus() && !press) {
        if (mouse.x < edge) dx--; else if (mouse.x > view.width - edge) dx++;
        if (mouse.y < edge) dy--; else if (mouse.y > view.height - edge) dy++;
    }
    if (dx || dy) panBy(dx * pace, dy * pace);
    ui.hover = mouse.overPanel || press ? null : under();
    if (ui.hover?.kind && !ui.isWatching && !canSee(ui.me, ui.hover)) ui.hover = null;
    if (ui.isFounding && !mouse.overPanel) { const m = toMap(mouse.x, mouse.y); cmd.aimTown(m.x, m.y, now); }
}
