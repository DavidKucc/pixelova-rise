// js/modules/ui.js
// Zodpovídá za veškerou interakci s DOM elementy (vše mimo Canvas).

console.log('[DEBUG] ui.js loaded v=240');

import * as C from './config.js?v=240';
import { gameState } from './state.js?v=240';
import { forestCover, isHiddenFromAll } from './combat.js?v=240';
import { structurePrice, countMines } from './match.js?v=240';
import { captureStructure } from './game.js?v=240';
import { armySize, supplyLimit, recruitCost, affordableRecruits } from './supply.js?v=240';
import { guardsOf } from './guards.js?v=240';

function getEl(id) {
    const el = document.getElementById(id);
    if (!el) console.warn(`[UI] Element s ID "${id}" nebyl nalezen!`);
    return el;
}

export const ui = {
    get viewport() { return getEl('game-viewport'); },
    get gold() { return getEl('gold-display'); },
    get income() { return getEl('income-display'); },
    get units() { return getEl('units-display'); },
    get expeditions() { return getEl('expeditions-display'); },
    get buyUnitBtn1() { return getEl('buy-unit-1'); },
    get buyUnitBtn10() { return getEl('buy-unit-10'); },
    get buyUnitBtnMax() { return getEl('buy-unit-max'); },
    get slider() { return getEl('expedition-slider'); },
    get sliderValue() { return getEl('expedition-slider-value'); },
    get actionPanel() { return getEl('action-panel'); },
    get log() { return getEl('log-container'); },
    get resetBtn() { return getEl('reset-button'); },
    get expeditionList() { return getEl('expedition-list'); },
    get canvas() { return getEl('game-canvas'); },
    get ctx() {
        const c = getEl('game-canvas');
        return c ? c.getContext('2d') : null;
    }
};

export function updateUI() {
    const player = gameState.players[gameState.myPlayerId];
    if (!player) return;

    const stats = {
        'gold-display': Math.floor(player.gold),
        'income-display': `${player.income} 💰/s`,
        'units-display': player.units,
        'supply-display': `${armySize(player)} / ${supplyLimit(player)}`,
        'expeditions-display': player.activeExpeditions.length
    };

    for (const [id, val] of Object.entries(stats)) {
        const el = getEl(id);
        if (el) el.textContent = val;
    }

    const supply = getEl('supply-display');
    if (supply) supply.style.color = armySize(player) >= supplyLimit(player) ? '#ffb74d' : '';

    const b1 = ui.buyUnitBtn1;
    const b10 = ui.buyUnitBtn10;
    const bMax = ui.buyUnitBtnMax;

    if (b1) {
        b1.disabled = player.gold < recruitCost(player, 1);
        b1.textContent = `+1 (${recruitCost(player, 1)}💰)`;
    }
    if (b10) b10.disabled = player.gold < recruitCost(player, 10);
    if (bMax) {
        bMax.disabled = player.gold < recruitCost(player, 1);
        bMax.textContent = `MAX (${affordableRecruits(player)})`;
    }
    updateOffer();
    updateGuardNote();

    updateSliderLabel();
    updateMatchHud();
}

// --- ZÁPAS (v236) ---
function formatTime(seconds) {
    const s = Math.max(0, Math.floor(seconds));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function makeEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
}

function countSites(playerId) {
    let count = 0;
    gameState.structures.forEach(s => { if (s.ownerId === playerId && s.type.includes('crystal_site')) count++; });
    return count;
}

// Čas, body, držená místa a území všech hráčů
function updateMatchHud() {
    const price = getEl('mine-price-display');
    if (price) price.textContent = `${C.MINE_BASE_PRICE + C.MINE_PRICE_STEP * countMines(gameState.myPlayerId)} 💰`;

    const time = gameState.matchTime;
    let phase = `konec v ${formatTime(C.MATCH_END)}`;
    if (time < C.MATCH_POINTS_FROM) phase = `body až od ${formatTime(C.MATCH_POINTS_FROM)}`;
    else if (time >= C.MATCH_TRIPLE_FROM) phase = `body ×3, ${phase}`;
    else if (time >= C.MATCH_DOUBLE_FROM) phase = `body ×2, ${phase}`;
    const clock = getEl('match-clock');
    if (clock) clock.textContent = `${formatTime(time)} · ${phase}`;

    const list = getEl('match-players');
    if (!list) return;
    list.innerHTML = '';
    Object.values(gameState.players).forEach(p => {
        const row = makeEl('div', 'match-row');
        const name = makeEl('span', 'match-name', p.name);
        name.style.color = p.borderColor;
        const bar = makeEl('div', 'match-bar');
        const fill = makeEl('div', 'match-bar-fill');
        fill.style.width = `${Math.min(100, 100 * (p.points || 0) / C.MATCH_POINTS_TO_WIN)}%`;
        fill.style.background = p.color;
        bar.appendChild(fill);
        bar.appendChild(makeEl('span', 'match-points', `${p.points || 0} / ${C.MATCH_POINTS_TO_WIN}`));
        row.appendChild(name);
        row.appendChild(bar);
        row.appendChild(makeEl('span', 'match-extra', `💎 ${countSites(p.id)}`));
        row.appendChild(makeEl('span', 'match-extra', `🏳️ ${(100 * (p.land || 0) / (C.GRID_SIZE * C.GRID_SIZE)).toFixed(1)} %`));
        list.appendChild(row);
    });
}

export function showMatchResult(result) {
    updateUI();
    const screen = getEl('match-result');
    if (!screen) return;
    const won = result.winnerId === gameState.myPlayerId;
    const winner = gameState.players[result.winnerId];
    const reasons = {
        base: `${winner?.name} dobyl soupeřovu základnu.`,
        points: `${winner?.name} nasbíral ${C.MATCH_POINTS_TO_WIN} bodů.`,
        time: winner ? `Čas vypršel, víc bodů má ${winner.name}.` : 'Čas vypršel a body jsou vyrovnané.',
        left: `${winner?.name} vyhrál, soupeř odešel ze hry.`,
        network: result.message
    };
    const title = getEl('match-result-title');
    if (result.reason === 'network') title.textContent = 'KONEC HRY';
    else title.textContent = !winner ? 'REMÍZA' : (won ? 'VÍTĚZSTVÍ!' : 'PORÁŽKA');
    title.style.color = !winner ? '#ffb74d' : (won ? '#66bb6a' : '#ef5350');
    getEl('match-result-reason').textContent = `${reasons[result.reason]} Zápas trval ${formatTime(result.time)}.`;

    const table = getEl('match-result-table');
    table.innerHTML = '';
    const addRow = (cells, tag, color) => {
        const row = makeEl('tr');
        cells.forEach((text, i) => {
            const cell = makeEl(tag, '', text);
            if (color && i === 0) cell.style.color = color;
            row.appendChild(cell);
        });
        table.appendChild(row);
    };
    if (result.standings.length > 0) addRow(['Hráč', 'Body', 'Místa', 'Území', 'Doly', 'Vojáci'], 'th');
    result.standings.forEach(p => addRow([p.name, p.points, p.sites, `${(100 * p.land).toFixed(1)} %`, p.mines, p.units], 'td', p.color));
    screen.style.display = 'flex';
}

export function updateSliderLabel() {
    const player = gameState.players[gameState.myPlayerId];
    if (!player) return;
    const slider = ui.slider;
    const sliderVal = ui.sliderValue;
    if (!slider || !sliderVal) return;
    const p = slider.value;
    const u = Math.max(1, Math.ceil(player.units * (p / 100)));
    sliderVal.textContent = `${p}% (${u} ⚔️)`;
}

export function updateExpeditionsPanel() {
    const player = gameState.players[gameState.myPlayerId];
    const list = ui.expeditionList;
    if (!list || !player) return;
    list.innerHTML = '';
    if (player.activeExpeditions.length === 0) {
        list.innerHTML = '<p style="text-align:center; font-style:italic; font-size: 0.9em; color: #888;">Žádné aktivní expedice.</p>';
        return;
    }
    player.activeExpeditions.forEach(exp => {
        const item = document.createElement('div');
        item.className = 'expedition-item';

        // v237: Co s armádou zrovna je, ať hráč nemusí hádat z barev
        let state = '';
        if (exp.flank > 0.3) state = ' ⚠️ napadený bok';
        else if (exp.dug >= C.DIG_MAX) state = ' 🛡️ zakopaná';
        else if (exp.dug > 0) state = ' ⏳ zakopává se';
        if (isHiddenFromAll(exp)) state += ' 🌿 v úkrytu';
        else if (forestCover(exp) > 0.25) state += ' 🌲 kryje ji les';
        else if (exp.inSwamp > 0.3) state += ' 🥾 brodí se bažinou';

        item.appendChild(makeEl('span', '', `Expedice #${exp.id} (${Math.round(exp.unitsLeft)}/${Math.round(exp.initialUnits)} ⚔️)${state}`));
        const bar = makeEl('div', 'expedition-progress-bar'), fill = makeEl('div', 'expedition-progress');
        fill.style.width = `${exp.progress * 100}%`;
        bar.appendChild(fill);
        item.appendChild(bar);
        list.appendChild(item);
    });
}

// Co se v panelu mění, i když hráč na nic nekliká: tlačítko Obsadit a řádek o strážcích (v240)
let offer = null;
let guardNote = null;

function updateOffer() {
    if (!offer) return;
    const player = gameState.players[gameState.myPlayerId], price = structurePrice(player.id, offer.struct);
    offer.button.textContent = `Obsadit (${price}💰)`;
    offer.button.disabled = player.gold < price;
}

function updateGuardNote() {
    if (!guardNote) return;
    const guards = guardsOf(guardNote.struct);
    guardNote.line.textContent = guards ? `⚔️ Strážci: ${Math.ceil(guards.unitsLeft)}. Nejdřív je musíš porazit.` : '';
}

export function updateActionPanel() {
    const panel = ui.actionPanel;
    if (!panel) return;
    offer = guardNote = null;
    panel.innerHTML = '';
    const struct = gameState.structures.get(gameState.selectedStructureId);
    const player = gameState.players[gameState.myPlayerId];
    if (!struct || !player) {
        panel.appendChild(makeEl('h3', '', 'Akční Panel'));
        panel.appendChild(makeEl('p', '', 'Klikni na budovu pro info.'));
        return;
    }
    const note = (text) => panel.appendChild(makeEl('p', 'panel-note', `ℹ️ ${text}`));
    const holder = gameState.players[struct.ownerId];
    panel.appendChild(makeEl('h3', '', struct.data.name));
    if (guardsOf(struct)) {
        guardNote = { struct, line: makeEl('p', 'panel-note') };
        panel.appendChild(guardNote.line);
        updateGuardNote();
    }

    if (struct.type.includes('crystal_site')) {
        note(`Dává body k vítězství. Obsadíš ho, když u něj ${C.SITE_CAPTURE_TIME} sekund stojí jen tvoje armáda (aspoň ${C.SITE_MIN_UNITS} vojáků).`);
        panel.appendChild(makeEl('p', 'panel-note', !holder ? 'Zatím ho nikdo nedrží.' : (holder === player ? 'Držíš ho ty.' : `Drží ho ${holder.name}.`)));
    } else if (struct.type.includes('mine') && holder !== player) {
        note(`Pošli k dolu armádu. ${holder ? 'Soupeři ho sebereš' : 'Koupí ho'} za ${structurePrice(player.id, struct)}💰.${struct.data.rich ? ' Dává dvojnásobek zlata.' : ''}`);
    } else {
        if (struct.type.includes('village')) note(`${struct.data.drafted ? '' : `Přidá se k tobě ${struct.data.unit_bonus} vojáků. `}Počet vojáků, které uživíš, zvýší o ${C.SUPPLY_PER_VILLAGE}.`);
        if (!holder) {
            const button = makeEl('button');
            button.onclick = () => captureStructure(player.id, struct.id);
            panel.appendChild(button);
            offer = { button, struct };
            updateOffer();
        } else if (holder !== player) {
            note(`Patří hráči ${holder.name}. Koupit ji nejde, pošli k ní armádu.`);
        }
    }
}

export function logMessage(message, type = 'info') {
    const log = ui.log;
    if (!log) return;
    const msgEl = document.createElement('div');
    msgEl.textContent = `> ${type === 'win' ? '💰' : '⚔️'} ${message}`; // jen text: ve zprávách jsou přezdívky cizích lidí
    log.prepend(msgEl);
    if (log.children.length > 50) log.removeChild(log.lastChild);
}

export function createContextMenu(x, y) {
    removeContextMenu();
    const menu = document.createElement('div');
    menu.className = 'context-menu';
    menu.style.left = `${x}px`; menu.style.top = `${y}px`;
    document.body.appendChild(menu);
    return menu;
}

export function removeContextMenu() {
    document.querySelector('.context-menu')?.remove();
}
