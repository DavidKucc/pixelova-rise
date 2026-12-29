// Nabídka u hradu a osady: pravé tlačítko na vlastní místo ukáže všechno, co se tam dá udělat. Klávesy k tomu nejsou potřeba.
import { S, levelOf } from '../sim/state.js';
import * as C from '../sim/config.js';
import { priceOf, recruitRefusal, rallyOf, yieldOf } from '../sim/people.js';
import { townWood, garrisonOf } from '../sim/towns.js';
import { garrisonLimit } from '../sim/squads.js';
import { view, toScreen } from '../view/camera.js';
import { svg } from '../view/icons.js';
import { townName } from '../view/names.js';
import { craftPanel, costOf, wallsNote, LEVELS } from './hud.js';
import * as cmd from './commands.js';

const { ui } = cmd, box = document.getElementById('popup');
let town = null, last = '', dx = 0, dy = 0;

/** Otevře nabídku u myši. Souřadnice jsou v bodech obrazovky. */
export function openPopup(t, x, y) {
    const [tx, ty] = toScreen(t.x, t.y);
    town = t; last = ''; dx = x + 14 - tx / view.ratio; dy = y - 24 - ty / view.ratio;
    ui.menuUses = (ui.menuUses || 0) + 1;
    cmd.select([t]);
    box.hidden = false;
    drawPopup(); placePopup();
}
function closePopup() { town = null; box.hidden = true; }

/** Drží se u svého místa, i když se mapa pod ní posune. */
export function placePopup() {
    if (!town) return;
    const [x, y] = toScreen(town.x, town.y).map(v => v / view.ratio);
    if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return closePopup();
    box.style.left = Math.round(Math.max(8, Math.min(innerWidth - box.offsetWidth - 8, x + dx))) + 'px';
    box.style.top = Math.round(Math.max(8, Math.min(innerHeight - box.offsetHeight - 8, y + dy))) + 'px';
}

const amount = (v) => v.toLocaleString('cs-CZ', { maximumFractionDigits: v < 10 ? 1 : 0 });
function gives(t) {
    if (t.isHungry) return '<p class="warn">Je obklíčený a hladoví: ubývají mu obránci a dává jen třetinu surovin. Přiveď k němu víc vojáků.</p>';
    if (t.isCastle) return `<p>Dává ${C.PEOPLE_BASE} lidí a ${C.WOOD_BASE} dřeva za minutu.</p>`;
    if (!t.linked || !t.soil) return '<p class="warn">Bez spojení s hradem nic nedává.</p>';
    const list = Object.entries(yieldOf(t.soil)).filter(([, v]) => v >= 0.05).map(([k, v]) => `<span>${svg(k)}${amount(v)}</span>`);
    return `<p class="gives">${list.length ? 'Dává za minutu' + list.join('') : 'Zatím nic nedává, její země teprve roste.'}</p>`;
}

/** Ceny a zákazy se pořád mění, takže se nabídka překresluje spolu s ostatními panely. */
export function drawPopup() {
    if (!town) return;
    if (town.owner !== ui.me || ui.isWatching || ui.isFounding || !S.towns.includes(town) || cmd.selectedTown() !== town) return closePopup();
    const t = town, p = S.players[ui.me], inside = garrisonOf(t), sent = cmd.guardsOf(t).length, limit = garrisonLimit(t), wood = townWood(ui.me), isRally = rallyOf(ui.me) === t, isOpen = t.isCastle || (t.linked && !(t.siegeBy >= 0));
    const recruits = Object.entries(C.KINDS).map(([k, v]) => `<button data-act="train" data-kind="${k}" data-tip="card-${k}" class="${recruitRefusal(ui.me, k) ? 'no' : ''}">${svg(k)}<b>${v.name}</b><i></i><small>${costOf(priceOf(ui.me, k))}</small></button>`).join('');
    const html = `<h3>${townName(t)}<small>${t.isCastle ? '' : LEVELS[levelOf(t)] + ', '}domobrana ${Math.ceil(t.militia)}</small></h3>${gives(t)}`
        + (t.isCastle ? `<p class="key">${wallsNote()}</p>` : `<h4>${t.craft ? C.CRAFTS[t.craft].name : 'Obor osady'}</h4>${craftPanel(t)}`)
        + (isOpen ? `<h4>Naverbovat sem</h4><div class="crafts">${recruits}</div>` : `<p class="warn">Noví vojáci se sem teď nedostanou: osada je ${t.linked ? 'napadená' : 'odříznutá'}.</p>`)
        + `<div class="acts"><button data-act="found" data-tip="card-town">${svg('town')}Založit osadu<span class="${p.wood < wood ? 'less' : ''}">${svg('wood')}${wood}</span></button>`
        + `<button data-act="rally" data-tip="rally" ${isRally ? 'disabled' : ''}>${isRally ? 'Sem chodí nováčci' : 'Noví vojáci sem'}</button>`
        + `<button data-act="send" data-tip="guards" ${sent >= limit ? 'disabled' : ''}>${svg('helmet')}${sent >= limit ? 'Posádka je plná' : `Poslat sem posádku<span>${sent} ze ${limit}</span>`}</button>`
        + (inside.length ? `<button data-act="guards">Vybrat posádku</button>` : '') + '</div>';
    if (html !== last) { last = html; box.innerHTML = html; }
}

const ACTS = {
    train: (d) => cmd.train(d.kind, town), craft: (d) => cmd.craft(d.kind), trade: (d) => cmd.trade(Number(d.n)), rally: cmd.rally, send: () => cmd.sendGuards(town),
    found: () => { closePopup(); cmd.startFounding(true); }, guards: () => { cmd.callGuards(); closePopup(); }
};
// Nabídka se pořád překresluje, takže se stejně jako u panelů čeká na stisk, ne na celé kliknutí. Klávesnice posílá click s detail 0.
function press(e) { const b = e.target.closest('button'); if (!b || b.disabled) return; ACTS[b.dataset.act]?.(b.dataset); last = ''; drawPopup(); }
box.addEventListener('pointerdown', (e) => { e.preventDefault(); if (e.button === 0) press(e); });
box.addEventListener('click', (e) => { if (e.detail === 0) press(e); });
addEventListener('pointerdown', (e) => { if (town && !box.contains(e.target)) closePopup(); }, true); // klik kamkoli jinam ji zavře
addEventListener('keydown', (e) => { if (town && e.code === 'Escape') { closePopup(); e.stopImmediatePropagation(); } }, true);
