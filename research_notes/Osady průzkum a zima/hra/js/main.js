// Spojuje hru, kreslení a ovládání. Hra běží po desetinách sekundy, obrazovka tak rychle, jak zvládne.
import { S, castleOf } from './sim/state.js';
import * as C from './sim/config.js';
import { startGame, step } from './sim/game.js';
import { createSquad, giveOrder } from './sim/squads.js';
import { view, resize, updateCamera, lookAt } from './view/camera.js';
import { prepareGround, drawGround, isGroundReady } from './view/ground.js';
import { forgetSprites } from './view/art.js';
import { drawWorld, resetWorld, setViewer, forgetRoads } from './view/world.js';
import { drawMinimap } from './view/minimap.js';
import { namePlaces, forgetTownNames } from './view/names.js';
import { ui } from './ui/commands.js';
import { listen, updateControls } from './ui/controls.js';
import { openPopup, drawPopup, placePopup } from './ui/popup.js';
import { buildHud, drawHud, drawTip, readEvents, resetHud, showBanner, pings } from './ui/hud.js';
import { buildMenu, showMenu, toggleHelp, showEnd, newSeed } from './ui/menu.js';

const $ = (id) => document.getElementById(id), world = $('world'), ctx = world.getContext('2d');
if (self !== top) document.documentElement.classList.add('framed');
const asked = new URLSearchParams(location.search), SPEEDS = [0.5, 1, 2, 4];
let last = performance.now(), waiting = 0, snow = 0, hudAt = 0, wasPaused = false, isReady = false, wasWinter = false, played = null, brokenAt = 0, mendAt = 0;
const tell = (text, isBroken = false) => { $('loading').textContent = text; $('loading').hidden = !text; $('loading').classList.toggle('broken', isBroken); };

function fit() {
    const ratio = Math.min(2, devicePixelRatio || 1), w = Math.round(innerWidth * ratio), h = Math.round(innerHeight * ratio);
    if (world.width === w && world.height === h) return;
    world.width = w; world.height = h;
    resize(w, h, ratio);
}

export function begin({ foes = 1, ai = {}, seed = 1, isEndless = false, isWatching = false, isAuto = false }) {
    isReady = false;
    const names = isWatching ? undefined : 'Ty';
    startGame({ seed, isEndless, players: [{ isAI: isWatching || isAuto, ai, ...(names ? { name: names } : {}) }, ...Array.from({ length: foes }, () => ({ isAI: true, ai }))] });
    Object.assign(ui, { me: 0, isWatching, hover: null, isFounding: false, ghost: null, drag: null, line: null, orders: [], groups: {}, lastPlace: null, isPaused: false, speed: 1, menuUses: 0 });
    ui.selected.clear();
    fit(); prepareGround();
    namePlaces(); forgetTownNames(); resetWorld(); resetHud(); setViewer(0, isWatching);
    snow = 0; wasWinter = false; waiting = 0; last = performance.now();
    const home = castleOf(0);
    lookAt(home.x + 8, home.y + 6, 11.5, true);
    if (!isWatching) showBanner({ icon: 'map', title: S.region, text: (foes > 1 ? 'Soupeři mají hrady někde na mapě a ty nevíš kde. Hledá je tvůj zvěd.' : 'Soupeřův hrad je někde na mapě a ty nevíš kde. Hledá ho tvůj zvěd.') + (isEndless ? ' Hraje se bez limitu, dokud nezbude jediný hrad.' : '') });
    isReady = true;
}

function start(options) {
    played = options;
    tell('Kreslím mapu…');
    // Dva snímky počkat, ať je nápis vidět dřív, než se začne malovat mapa
    requestAnimationFrame(() => requestAnimationFrame(() => { begin(options); ui.isEnded = false; tell(''); showMenu(false); $('hud').hidden = false; ui.isRunning = true; })); // konec se smí hlásit znovu, až když je stará hra pryč
}

const pause = () => { ui.isPaused = !ui.isPaused; };
const changeSpeed = (by) => { ui.speed = SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, SPEEDS.indexOf(ui.speed) + by))]; };
function help() { const isOn = toggleHelp(); if (isOn) { wasPaused = ui.isPaused; ui.isPaused = true; } else ui.isPaused = wasPaused; }

/** Posune hru o tolik sekund bez kreslení (jen na zkoušky). */
export function skip(seconds) { for (let k = 0; k < seconds * 10 && !S.over; k++) step(); readEvents(); }

/** Prohlížeči spadla grafika, třeba mu došla paměť. Hra stojí, dokud nenamaluje krajinu na nové plátno. */
function mend(now) {
    if (!brokenAt) { brokenAt = now; mendAt = now + 400; }
    if (ui.isRunning) tell(now - brokenAt < 9000 ? 'Prohlížeči spadla grafika. Hra zatím stojí a krajinu hned namaluje znovu.' : 'Prohlížeč grafiku zatím nepouští. Hra stojí a zkouší to dál, může to trvat dvě minuty. F5 pomůže hned, ale zápas začne znovu.', true);
    if (now < mendAt) return;
    mendAt = now + 1000;
    if (prepareGround()) { forgetSprites(); brokenAt = 0; tell(''); }
}

function frame(now) {
    requestAnimationFrame(frame);
    const real = Math.min(0.1, Math.max(0, now - last) / 1000); last = now;
    if (!isReady) return;
    fit();
    if (!isGroundReady()) return mend(now);
    const speed = ui.isPaused || S.over || ui.isEnded ? 0 : ui.speed;
    waiting += real * speed;
    for (let k = 0; k < 10 && waiting >= C.DT; k++) { step(); waiting -= C.DT; }
    if (waiting > C.DT) waiting = 0;
    if (S.winter !== wasWinter) { wasWinter = S.winter; forgetRoads(); }
    readEvents();
    updateControls(real, now); updateCamera(real);
    const want = S.winter ? 1 : 0, autumn = S.winter ? 1 : Math.max(0, Math.min(1, (38 - S.untilChange) / 30));
    snow += Math.max(-real * Math.max(1, speed) / 4, Math.min(real * Math.max(1, speed) / 6, want - snow));
    drawGround(view, now, { viewer: ui.me, ghost: ui.isFounding ? ui.ghost?.mask : null, ghostOk: !ui.ghost?.price, snow, autumn, showAll: ui.isWatching });
    drawWorld(ctx, now, real * speed, { ...ui, time: S.time + waiting });
    if (!ui.isRunning) return;
    drawMinimap($('minimap'), now, ui.me, ui.isWatching, pings);
    if (now - hudAt > 120) { hudAt = now; drawHud(now); drawPopup(); }
    placePopup(); drawTip();
    if ((S.over || (S.players[ui.me].out && !ui.isWatching)) && !ui.isEnded) { ui.isEnded = true; showEnd(ui.me, { onNew: () => start({ ...played, seed: newSeed() }), onSame: () => start(played), onMenu: () => { ui.isRunning = false; $('hud').hidden = true; showMenu(true); } }); }
}

fit();
buildHud({ onPause: pause, onSpeed: changeSpeed, onHelp: help });
$('help').addEventListener('close', help);
buildMenu(start);
world.addEventListener('contextrestored', forgetSprites);
listen(world, $('minimap'), { onHelp: help, onPause: pause, onSpeed: changeSpeed, onTown: openPopup });
if (asked.has('divak') || asked.has('mapa')) start({ foes: Number(asked.get('souperu')) || 1, seed: Number(asked.get('mapa')) || 1, isEndless: asked.has('bezlimitu'), isWatching: asked.has('divak'), isAuto: asked.has('sam') });
requestAnimationFrame(frame);
window.T = { S, ui, view, begin, skip, lookAt, step, createSquad, giveOrder, settle: () => { snow = S.winter ? 1 : 0; } }; // jen na zkoušky
