// Panely kolem mapy: suroviny, rok, podíl země, výběr, karty, první kroky a hlášení.
import { S, isSoldier, fullSize, soldiersOf, squadsOf, levelOf, townsOf, byId } from '../sim/state.js';
import { land, at, openCells } from '../sim/map.js';
import * as C from '../sim/config.js';
import { winShare } from '../sim/game.js';
import { incomeOf, cancelRecruit, priceOf, rallyOf } from '../sim/people.js';
import { townWood, militiaMax, garrisonOf } from '../sim/towns.js';
import { craftRefusal, craftPrice, craftsOf, tradeFlow, lastsFor } from '../sim/crafts.js';
import { isExplored, isHidden, isSeen, findName, findGift } from '../sim/vision.js';
import { svg } from '../view/icons.js';
import { view, lookAt, toMap } from '../view/camera.js';
import { note, knownTown, timeText as clock } from '../view/world.js';
import { townName } from '../view/names.js';
import * as cmd from './commands.js';
import { mouse, goToTreasure } from './controls.js';

const { ui } = cmd, $ = (id) => document.getElementById(id);
const set = (el, html) => { if (el.last !== html) { el.last = html; el.innerHTML = html; } }; // přepisuje jen to, co se změnilo
export const percent = (part) => (part * 100).toLocaleString('cs-CZ', { maximumFractionDigits: part < 0.1 ? 1 : 0 }) + ' %';
export { clock };
const people = (n) => n === 1 ? 'člověk' : n < 5 ? 'lidi' : 'lidí';
const me = () => S.players[ui.me];

const COUNTERS = { spear: ['jízdu', 'lučištníky'], bow: ['kopí', 'jízdu'], horse: ['lučištníky', 'kopí'] };
const KEYS = { spear: 'Q', bow: 'W', horse: 'E', scout: 'R' };
export const LEVELS = ['tábor', 'vesnice', 'městečko'];

export function buildHud({ onPause, onSpeed, onHelp }) {
    set($('resources'), ['people', 'wood', 'iron'].map(k => `<div class="res" data-tip="${k}">${svg(k)}<b id="r-${k}"></b><span id="i-${k}"></span></div>`).join(''));
    set($('clock'), `<button id="c-pause" title="Pauza (mezerník)">${svg('pause')}</button>${[0.5, 1, 2, 4].map(v => `<button data-speed="${v}" title="Rychlost hry (klávesy − a +)">${v === 0.5 ? '½' : v}×</button>`).join('')}<button id="c-help" title="Jak se hraje (F1)">${svg('help')}</button>`);
    $('c-pause').onclick = onPause; $('c-help').onclick = onHelp;
    document.querySelectorAll('[data-speed]').forEach(b => { b.onclick = () => { ui.speed = Number(b.dataset.speed); if (ui.isPaused) onPause(); }; });
    const card = (id, key, icon, name, cost) => `<button class="card" id="${id}" data-tip="${id}"><kbd>${key}</kbd><em></em><div class="top">${svg(icon)}</div><b>${name}</b><div class="cost">${cost}</div></button>`;
    set($('buttons'), card('card-town', 'B', 'town', 'Osada', '') + Object.entries(C.KINDS).map(([k, v]) => card('card-' + k, KEYS[k], k, v.name, '')).join(''));
    $('card-town').onclick = () => cmd.startFounding();
    for (const k of Object.keys(C.KINDS)) $('card-' + k).onclick = () => cmd.train(k);
    // Panely se překreslují několikrát za vteřinu, takže se čeká na stisk, ne na celé kliknutí: to by se mohlo ztratit. Klávesnice posílá click s detail 0.
    const onPress = (id, act) => { $(id).addEventListener('pointerdown', (e) => { if (e.button === 0) act(e); }); $(id).addEventListener('click', (e) => { if (e.detail === 0) act(e); }); };
    const ACTS = { stop: cmd.stop, hold: cmd.hold, explore: cmd.explore, rally: cmd.rally, guards: cmd.callGuards, craft: (d) => cmd.craft(d.kind), trade: (d) => cmd.trade(Number(d.n)) };
    onPress('selection', (e) => { const act = e.target.closest('[data-act]')?.dataset, one = e.target.closest('[data-squad]')?.dataset.squad; if (one) { const q = byId(S.squads, Number(one)); if (q) cmd.select([q], e.shiftKey); } else if (act) ACTS[act.act](act); });
    onPress('queue', (e) => { const k = e.target.closest('[data-queue]')?.dataset.queue; if (k !== undefined) cancelRecruit(ui.me, Number(k)); });
    onPress('treasure', () => goToTreasure());
    onPress('banner', () => { if (banners[0]?.x !== undefined) lookAt(banners[0].x, banners[0].y); banners.shift(); });
    $('goals').addEventListener('click', (e) => { if (e.target.closest('button')) { goalsHidden = !goalsHidden; drawGoals(); } });
    ui.say = (text) => alertOf({ icon: 'help', tone: '#ffd98a', text });
    $('hud').onpointerdown = (e) => { if (e.target.closest('button')) e.preventDefault(); };
}

// === HORNÍ LIŠTA ===
export function drawHud(now) {
    const p = me(), income = p.income || incomeOf(p), flow = tradeFlow(p.id);
    for (const k of ['people', 'wood', 'iron']) {
        $('r-' + k).textContent = Math.floor(p[k]);
        const v = Math.round(income[k] + flow[k]), el = $('i-' + k);
        el.textContent = `${v < 0 ? '−' : '+'}${Math.abs(v)} za min`; el.className = v < 0 ? 'minus' : '';
    }
    const length = S.winter ? C.WINTER : C.SUMMER, isSoon = S.untilChange < 25;
    $('dial').style.setProperty('--part', (S.untilChange / length).toFixed(3)); $('dial').style.setProperty('--tone', S.winter ? '#a9dcff' : isSoon ? '#e8954a' : '#f2c14e');
    set($('dial'), svg(S.winter ? 'snow' : isSoon ? 'leaf' : 'sun'));
    $('season').className = isSoon ? 'soon' : '';
    $('season-name').textContent = `${S.isEndless ? `${S.year}. rok` : `${Math.min(S.year, C.YEARS)}. rok ze ${C.YEARS}`} · ${S.winter ? 'zima' : isSoon ? 'podzim' : 'léto'}`;
    $('season-next').textContent = S.winter ? (isLastYear() ? `konec hry za ${clock(S.untilChange)}` : `led roztaje za ${clock(S.untilChange)}`) : `řeky zamrznou za ${clock(S.untilChange)}`;
    const need = winShare(), order = [p, ...S.players.filter(q => q !== p)];
    set($('share-bar'), `<i style="width:${(p.share * 100).toFixed(1)}%;background:${p.color}"></i><i class="rest"></i>${order.slice(1).map(q => `<i style="width:${(q.share * 100).toFixed(1)}%;background:${q.color}"></i>`).join('')}${S.isEndless ? '' : `<u style="left:${need * 100}%"></u>`}`);
    const holder = S.players.find(q => q.holds > 0);
    set($('share-text'), holder ? `<b style="color:${holder === p ? '#a5dc7f' : '#ff8a70'}">${holder === p ? 'Držíš' : holder.name + ' drží'} ${Math.round(need * 100)} % země, výhra za ${Math.max(0, C.WIN_HOLD - holder.holds)} s</b>` : order.map(q => `<span>${q === p ? 'Ty' : q.name} ${q.out ? 'mimo hru' : percent(q.share)}</span>`).join('') + (S.players.length < 3 ? `<span style="color:#d9b566">${S.isEndless ? 'bez limitu' : `výhra ${Math.round(need * 100)} %`}</span>` : ''));
    document.querySelectorAll('[data-speed]').forEach(b => b.classList.toggle('on', !ui.isPaused && Number(b.dataset.speed) === ui.speed));
    $('c-pause').classList.toggle('on', ui.isPaused); $('paused').hidden = !ui.isPaused || !ui.isRunning;
    noticePlaces(); drawTreasure(); drawBanner(now);
    drawCards(); drawSelection(); drawGoals(); drawAlerts(now);
}

const costHtml = (cost, p) => Object.entries(cost).filter(([, v]) => v > 0).map(([k, v]) => `<span class="${p[k] < v ? 'less' : ''}">${svg(k)}${v}</span>`).join('');
function drawCards() {
    const p = me(), mine = squadsOf(ui.me), wood = townWood(ui.me);
    const fill = (id, cost, count, isOn) => { const el = $(id); set(el.querySelector('.cost'), costHtml(cost, p)); set(el.querySelector('em'), count ? String(count) : ''); el.classList.toggle('poor', Object.entries(cost).some(([k, v]) => p[k] < v)); el.classList.toggle('on', !!isOn); };
    fill('card-town', { people: C.TOWN_PEOPLE, wood }, townsOf(ui.me).filter(t => !t.isCastle).length + S.wagons.filter(w => w.owner === ui.me).length, ui.isFounding);
    for (const k of Object.keys(C.KINDS)) fill('card-' + k, priceOf(ui.me, k), mine.filter(q => q.kind === k).length);
    document.documentElement.style.setProperty('--me', cssLight(p.color));
    set($('queue'), p.queue.map((q, n) => `<button data-queue="${n}" title="Zrušit a vrátit, co stál" style="--part:${n ? 0 : Math.round((1 - Math.max(0, q.left) / C.KINDS[q.kind].time) * 100)}%">${svg(q.kind)}<span>${n ? 'čeká' : Math.max(0, Math.ceil(q.left)) + ' s'}</span></button>`).join(''));
}
const cssLight = (hex) => `color-mix(in srgb, ${hex} 45%, white)`;

// === VÝBĚR ===
function squadNote(q) {
    if (q.inTown) return [`Schovaní v osadě ${townName(byId(S.towns, q.inTown))}. Soupeř o nich neví. Pravým tlačítkem je pošleš ven.`, 'good'];
    if (!isSoldier(q)) return q.order.type === 'explore' ? (q.goal ? 'Objevuje mapu sám.' : 'Neznámý kraj je teď za vodou, čeká na zimu.') : 'Čeká. Klávesa X ho pošle dál objevovat.';
    if (q.flank > 0.3) return ['Dostává ránu do boku, ztrácí dvakrát tolik!', 'warn'];
    if (q.contactN > 0) return q.leaves ? ['Utíká z boje a dostává do zad.', 'warn'] : 'Bojuje.';
    if (q.sieging && S.time - q.sieging < 1) return { spear: 'Dobývá osadu.', bow: 'Střílí na obránce osady, sám nic neztrácí.', horse: 'Drancuje: bere osadě dřevo, železo i lidi.' }[q.kind];
    if (isHidden(q)) return ['Schovaný v lese. Kdo na něj narazí, dostane dvojnásob.', 'good'];
    const foreign = land[at(q.x, q.y)] !== q.owner + 1;
    if (S.winter && foreign) return ['Mrzne: mimo vlastní zemi v zimě ubývají lidi.', 'warn'];
    if (foreign && land[at(q.x, q.y)] > 0) return 'Na cizí zemi lidí pomalu ubývá.';
    if (q.units < fullSize(q) - 0.5) {
        const lacks = me().people <= C.REFILL_KEEP ? 'lidi' : Object.keys(C.REFILL_COST[q.kind] || {}).filter(k => me()[k] < 1).map(k => k === 'iron' ? 'železo' : 'dřevo')[0];
        return !q.home ? 'Doplní se, až bude na vlastní zemi.' : lacks ? [`Nemá se z čeho doplnit, chybí ${lacks}.`, 'warn'] : ['Doplňuje se.', 'good'];
    }
    if (q.still >= C.COVER_AFTER && q.kind !== 'horse') return ['Kryje se: ztrácí o pětinu míň.', 'good'];
    return q.order.type === 'idle' ? 'Hlídá: vyrazí na každého, kdo vleze na zem kolem.' : q.order.type === 'hold' ? 'Drží místo.' : 'Je na pochodu.';
}

const chainNote = (list) => { const n = Math.max(...list.map(q => q.next?.length || 0)); return n > 0 ? `<p>Pak ještě ${n} ${n === 1 ? 'rozkaz' : n < 5 ? 'rozkazy' : 'rozkazů'} v řadě.</p>` : ''; };
function drawSelection() {
    const el = $('selection');
    cmd.cleanSelection();
    const list = [...ui.selected], [one] = list;
    if (!one) return set(el, `<h3>Nic není vybrané</h3><p>Levým tlačítkem vyber oddíl, tažením víc oddílů. Pravým je pošli.</p><p class="key">Pravým na vlastní hrad nebo osadu otevřeš nabídku, co se tam dá dělat.</p>`);
    if (one.kind) {
        const mine = one.owner === ui.me, kind = C.KINDS[one.kind], name = list.length > 1 ? `${list.length} ${list.length < 5 ? 'oddíly' : 'oddílů'}` : kind.name;
        const tiles = list.length > 1 ? `<div class="squads">${list.slice(0, 18).map(q => `<button data-squad="${q.id}" style="--full:${Math.round(q.units / fullSize(q) * 100)}%">${svg(q.kind)}${Math.ceil(q.units)}</button>`).join('')}</div>` : '';
        let text = '';
        if (list.length === 1) {
            const said = mine ? squadNote(one) : `Patří hráči ${S.players[one.owner].name}.`, [words, tone] = Array.isArray(said) ? said : [said, ''];
            text = `<p class="${tone}">${words}</p>` + (COUNTERS[one.kind] ? `<p>Platí na ${COUNTERS[one.kind][0]}, pozor na ${COUNTERS[one.kind][1]}.</p>` : '') + (mine ? chainNote(list) : '');
        } else { const hurt = list.filter(q => q.flank > 0.3).length, cold = list.filter(q => S.winter && !q.home && land[at(q.x, q.y)] !== q.owner + 1).length; if (hurt) text = `<p class="warn">Do boku dostává: ${hurt}</p>`; else if (cold) text = `<p class="warn">Mrzne mimo vlastní zem: ${cold}</p>`; text += chainNote(list); }
        const acts = mine ? `<div class="acts"><button data-act="stop">Stát <kbd>S</kbd></button><button data-act="hold">Držet místo <kbd>H</kbd></button>${list.some(q => q.kind === 'scout') ? '<button data-act="explore">Objevovat <kbd>X</kbd></button>' : ''}</div>` : '';
        return set(el, `<h3>${name}<small>${list.length === 1 ? `${Math.ceil(one.units)} z ${fullSize(one)}` : `${Math.ceil(list.reduce((s, q) => s + q.units, 0))} mužů`}</small></h3>${tiles}${text}${acts}`);
    }
    const t = one, known = knownTown(t), mine = t.owner === ui.me, isLive = mine || ui.isWatching || isSeen(ui.me, t.x, t.y), falls = (t.land + t.cuts) / openCells;
    if (!known || known.owner < 0) return set(el, `<h3>Opuštěná osada</h3><p>Přidá se k tomu, čí oddíl k ní dojde první, nebo čí země ji pohltí.</p>`);
    const craft = isLive ? t.craft : known.craft, inside = mine ? garrisonOf(t) : [];
    let html = `<h3>${townName(t)}<small>${t.isCastle ? 'hrad' : LEVELS[levelOf(known)]}${craft ? ', ' + C.CRAFTS[craft].name.toLowerCase() : ''}</small></h3>`;
    if (isLive) html += `<p>Domobrana ${Math.ceil(t.militia)}${t.linked ? ` z ${Math.round(militiaMax(t))}` : ''}${inside.length ? `, v posádce ${Math.ceil(inside.reduce((n, q) => n + q.units, 0))} kopiníků` : ''}.${t.linked ? '' : ` Bez spojení s hradem se doplní jen na ${Math.round(militiaMax(t))}.`}</p>`;
    if (t.isCastle) html += (isLive && t.isHungry ? `<p class="${mine ? 'warn' : 'good'}">Je obklíčený a hladoví: každou vteřinu mu ubude obránce.${mine ? '' : ' Vydrž!'}</p>` : '') + `<p class="key">${wallsNote(mine)}</p>`;
    else if (mine && !t.linked) html += `<p class="warn">${t.isCut ? 'Odříznutá od hradu' : 'Zatím nespojená s hradem'}: ${t.supplies > 0 ? `zásoby na ${lastsFor(t)} s` : 'právě pustne'}.</p>`;
    else if (t.cuts > 0.01 * openCells) html += `<p class="${mine ? 'warn' : 'good'}">${mine ? `Slabé místo: visí na ní další země. Když padne, přijdeš o ${percent(falls)} mapy.` : `Slabé místo: když ji dobudeš nebo odřízneš, soupeř přijde o ${percent(falls)} mapy.`}</p>`;
    else html += `<p>${mine ? 'Živí' : 'Patří k ní'} ${percent(t.land / openCells)} mapy.</p>`;
    if (mine) html += craftPanel(t) + `<div class="acts"><button data-act="rally" ${rallyOf(ui.me) === t ? 'disabled' : ''}>${rallyOf(ui.me) === t ? 'Sem chodí nováčci' : 'Noví vojáci sem <kbd>Y</kbd>'}</button>${inside.length ? '<button data-act="guards">Vybrat posádku</button>' : ''}</div>`;
    set(el, html);
}

const isLastYear = () => !S.isEndless && S.year >= C.YEARS;
/** Co hráč potřebuje o hradech vědět: jak jim ubývá obránců a co se stane, když padnou. */
export function wallsNote(isMine = true) {
    const next = C.castleMilitia(S.year + 1);
    return (next < C.castleMilitia(S.year) && !isLastYear() ? `Příští rok bude mít nejvýš ${next} obránců. ` : '') + (isMine ? 'Když padne, dobyvatel převezme celou tvou říši.' : 'Když ho dobudeš, převezmeš celou říši.');
}

const CRAFT_KEYS = { fort: 'T', market: 'U', granary: 'I', barracks: 'O' }, THINGS = { people: 'lidi', wood: 'dřevo', iron: 'železo' };
export const costOf = (cost) => Object.entries(cost).filter(([, v]) => v > 0).map(([k, v]) => `<span class="${me()[k] < v ? 'less' : ''}">${svg(k)}${v}</span>`).join('');
/** Obor vlastní osady: nabídka, stavba, nebo u tržiště co se za co mění. */
export function craftPanel(t) {
    if (t.isCastle) return '';
    if (t.work) return `<p class="key">Staví se ${C.CRAFTS[t.work.kind].name.toLowerCase()}, hotovo za ${Math.ceil(t.work.left)} s.</p>`;
    if (!t.craft && levelOf(t) < 1) return '<p>Až vyroste na vesnici, může dostat obor.</p>';
    if (!t.craft) return `<div class="crafts">${Object.entries(C.CRAFTS).map(([k, v]) => { const no = craftRefusal(t, ui.me, k); return `<button data-act="craft" data-kind="${k}" data-tip="craft-${k}" class="${no ? 'no' : ''}">${svg(k)}<b>${v.name}</b><kbd>${CRAFT_KEYS[k]}</kbd><small>${costOf(craftPrice(ui.me, k))}</small></button>`; }).join('')}</div>`;
    if (t.craft !== 'market') return `<p class="key">${C.CRAFTS[t.craft].gift}</p>`;
    const now = C.TRADES[t.trade || 0];
    return (t.isTrading ? '' : `<p class="warn">Obchod stojí: ${THINGS[now.give]} dochází.</p>`) + `<div class="crafts">${C.TRADES.map((o, n) => `<button data-act="trade" data-n="${n}" class="${n === (t.trade || 0) ? 'on' : ''}">${svg('swap')}<b>${THINGS[o.give]} za ${THINGS[o.get]}</b><i></i><small>${o.much} → ${o.more} za minutu</small></button>`).join('')}</div>`;
}

// === POKLAD A VELKÉ NÁPISY ===
const SIDES = ['východně', 'jihovýchodně', 'jižně', 'jihozápadně', 'západně', 'severozápadně', 'severně', 'severovýchodně'];
const whereIs = (spot) => { const c = S.towns.find(t => t.isCastle && t.owner === ui.me); return c ? `${SIDES[(Math.round(Math.atan2(spot.y - c.y, spot.x - c.x) / (Math.PI / 4)) + 8) % 8]} od tvého hradu` : ''; };
const PRIZE = `${C.TREASURE.people} lidí, ${Math.round(C.TREASURE.wood)} dřeva a ${Math.round(C.TREASURE.iron)} železa`;
/** Štítek s pokladem visí pod horní lištou celou dobu, takže ho nejde přehlédnout. Kliknutí skočí na místo. */
function drawTreasure() {
    const t = S.treasure, el = $('treasure');
    el.hidden = !t;
    if (!t) return;
    const isDug = t.isOpen && t.digger >= 0 && t.dug > 0, mine = t.digger === ui.me && !ui.isWatching;
    el.classList.toggle('open', t.isOpen);
    set(el, `${svg('chest')}<span>${!t.isOpen ? `Poklad ${whereIs(t)} se objeví za <b>${clock(S.untilChange)}</b>` : t.isFought ? 'O poklad se bojuje!' : isDug ? (mine ? `Kopeš poklad, ještě <b>${Math.ceil(C.TREASURE_TIME - t.dug)} s</b>` : 'Soupeř kope poklad!') : `Poklad ${whereIs(t)} čeká, pošli tam oddíl`}</span><kbd>P</kbd>`);
}

let banners = [];
export function showBanner({ icon, title, text, x, y, isCold, isBad, life = 8000 }) { banners.push({ icon, title, text, x, y, isCold, isBad, life }); if (banners.length > 3) banners.shift(); }
function drawBanner(now) {
    const el = $('banner');
    if (banners[0] && now - (banners[0].at ??= now) > (banners.length > 1 ? 4000 : banners[0].life)) banners.shift(); // novější zpráva čeká jen chvilku
    const b = banners[0];
    if (b) b.at ??= now;
    el.hidden = !b;
    if (!b) return;
    el.className = b.isCold ? 'cold' : b.isBad ? 'bad' : '';
    set(el, `<h2>${svg(b.icon)}${b.title}</h2><p>${b.text}</p>`);
}

const small = (text) => text[0].toLowerCase() + text.slice(1);
/** První pohled na vzácné místo se hlásí, ať hráč ví, proč o něj stát. */
function noticePlaces() {
    if (ui.isWatching) return;
    const known = me().knownPlaces ??= new Set();
    for (const p of S.places) {
        if (known.has(p) || !isExplored(ui.me, p.x, p.y)) continue;
        known.add(p);
        alertOf({ icon: p.kind, tone: INFO, text: `Vzácné místo: ${C.PLACES[p.kind].name.toLowerCase()}. Zaber ho a ${small(C.PLACES[p.kind].gift)}`, x: p.x, y: p.y, isBig: true });
    }
}

// === PRVNÍ KROKY ===
let goalsHidden = false;
const GOALS = [
    ['Klikni pravým tlačítkem na svůj hrad: otevře se nabídka', () => ui.menuUses > 0],
    ['Založ osadu: <kbd>B</kbd> a klikni na okraj svého kraje', p => p.founded > 0 || S.wagons.some(w => w.owner === p.id)],
    ['Naverbuj oddíl: <kbd>Q</kbd> <kbd>W</kbd> nebo <kbd>E</kbd>', p => p.queue.some(q => q.kind !== 'scout') || p.made && Object.keys(p.made).some(k => k !== 'scout')],
    ['Dosáhni osadou na ložisko železa (rezavá země)', p => p.soil?.ore > 30],
    ['Dej větší osadě obor: klikni na ni pravým tlačítkem', p => p.crafts && Object.keys(p.crafts).length > 0],
    ['Drž vzácné místo: pastviny, lom nebo pramen', p => S.places.some(o => o.owner === p.id)],
    ['Najdi soupeřovu osadu', p => S.towns.some(t => t.owner >= 0 && t.owner !== p.id && isExplored(p.id, t.x, t.y))],
    ['Vykopej poklad: v zimě se dozvíš, kde bude', p => p.treasures > 0],
    ['Naplánuj tažení: <kbd>Shift</kbd> a pravé tlačítko přidá další cíl', p => S.squads.some(q => q.owner === p.id && q.next.length > 0)],
    ['Vezmi soupeři slabé místo: značka s nůžkami', p => p.conquered > 0 || p.cutFoe > 0],
    ['Dobuď hrad: každý rok má míň obránců', p => p.castles > 0]
];
function drawGoals() {
    const p = me(), done = GOALS.map(([, test], k) => (p.goalsDone ??= [])[k] ||= !!test(p)), left = GOALS.filter((_, k) => !done[k]).slice(0, innerHeight < 780 ? 2 : 4); // v nízkém okně musí zbýt místo na panel osady
    $('goals').hidden = ui.isWatching || left.length === 0;
    set($('goals'), `<h3>První kroky ${done.filter(Boolean).length} z ${GOALS.length} <button>${goalsHidden ? 'ukázat' : 'skrýt'}</button></h3>` + (goalsHidden ? '' : `<ol>${left.map(([text], k) => `<li class="${k ? '' : 'now'}"><i></i><span>${text}</span></li>`).join('')}</ol>`));
}

// === HLÁŠENÍ ===
let alerts = [];
export const pings = [];
export function resetHud() { alerts = []; banners = []; pings.length = 0; goalsHidden = false; warnedAt = heldAt = -99; $('alerts').replaceChildren(); }
function alertOf({ icon, tone, text, x, y, isBig }) {
    const same = alerts.find(a => a.text === text && performance.now() - a.at < 9000);
    if (same) { same.at = performance.now(); return; }
    alerts.push({ icon, tone, text, x, y, at: performance.now(), life: isBig ? 14000 : 8000 });
    if (alerts.length > 6) alerts.shift();
    if (x !== undefined) ui.lastPlace = { x, y };
}
function drawAlerts(now) {
    alerts = alerts.filter(a => now - a.at < a.life);
    const box = $('alerts');
    for (const a of alerts) {
        if (!a.el) { a.el = document.createElement(a.x === undefined ? 'div' : 'button'); a.el.className = 'alert'; a.el.style.setProperty('--tone', a.tone); a.el.innerHTML = svg(a.icon) + `<span>${a.text}</span>`; if (a.x !== undefined) { a.el.onclick = () => lookAt(a.x, a.y); a.el.title = 'Ukázat na mapě'; } }
        a.el.classList.toggle('old', now - a.at > a.life * 0.7);
    }
    const els = alerts.map(a => a.el);
    if (box.children.length !== els.length || els.some((e, k) => box.children[k] !== e)) box.replaceChildren(...els);
}

const countTowns = (n) => `${n} ${n === 1 ? 'osada' : n > 1 && n < 5 ? 'osady' : 'osad'}`;
let warnedAt = -99, heldAt = -99; // kdy se naposled velkým nápisem hlásil útok na vlastní hrad a kdo drží dost země
const BAD = '#ff6a50', GOOD = '#8fd66f', INFO = '#ffd98a', COLD = '#9fd8ff';
/** Co se ve hře stalo, převede na hlášení a nápisy na mapě. */
export function readEvents() {
    for (const e of S.events.splice(0)) {
        const mine = e.owner === ui.me, name = e.town ? townName(e.town) : '', seesIt = ui.isWatching || (e.x && isSeen(ui.me, e.x, e.y));
        const tell = (icon, tone, text, isBig) => alertOf({ icon, tone, text, x: e.x || undefined, y: e.y || undefined, isBig }), ping = () => pings.push({ x: e.x, y: e.y, at: performance.now() });
        if (pings.length > 12) pings.shift();
        switch (e.kind) {
            case 'ambush': if (seesIt) note(e.x, e.y, 'Přepad!', mine ? '#ffe066' : '#ff9a80', 1.15); break;
            case 'fallen': if (mine) { tell('swords', BAD, e.text); ping(); } else if (seesIt) note(e.x, e.y, 'Oddíl padl', '#ffe3a8'); break;
            case 'find': if (mine) { tell('map', INFO, e.text); note(e.x, e.y, e.text.split(': ')[1], '#ffe066'); } break;
            case 'robbed': if (mine) { tell('town', BAD, 'Soupeř přepadl tvoje osadníky.', true); ping(); } else if (e.by === ui.me) { tell('wood', GOOD, 'Přepadl jsi osadníky a máš půlku jejich dřeva.'); note(e.x, e.y, 'Osadníci přepadeni', '#ffe066'); } break;
            case 'back': if (mine) tell('town', INFO, e.text); break;
            case 'founded': if (mine) { tell('town', GOOD, `${name}: nová osada stojí.`); note(e.x, e.y, name, '#fff6dc', 1.2); } break;
            case 'joined': if (mine) tell('town', GOOD, `${name}: opuštěná osada se přidala k tobě.`); break;
            case 'conquered':
                if (e.wasCastle) break; // o hradu mluví až hlášení, že padl
                if (mine) { tell('flag', GOOD, `Dobyl jsi osadu ${name}.`, true); note(e.x, e.y, 'Dobyto!', '#c9f59a', 1.4); }
                else if (e.from === ui.me) { tell('flag', BAD, `Soupeř ti dobyl osadu ${name}.`, true); ping(); } break;
            case 'siege':
                if (!mine) break;
                tell('shield', BAD, e.town.isCastle ? 'Soupeř útočí na tvůj hrad!' : `Soupeř útočí na osadu ${name}.`, true); ping();
                if (e.town.isCastle && !ui.isWatching && S.time - warnedAt > 60) { warnedAt = S.time; showBanner({ icon: 'castle', isBad: true, title: 'Soupeř útočí na tvůj hrad!', text: `Brání ho ${Math.ceil(e.town.militia)} mužů. Když padne, je konec a celou tvou říši převezme dobyvatel. Pošli tam vojáky.`, x: e.x, y: e.y }); } break;
            case 'hungry':
                if (mine && !ui.isWatching) { warnedAt = S.time; showBanner({ icon: 'castle', isBad: true, title: 'Tvůj hrad je obklíčený', text: 'Hladoví: každou vteřinu mu ubude obránce a dává jen třetinu surovin. Přestane to, až u něj budeš mít dost vlastních vojáků.', x: e.x, y: e.y }); ping(); }
                else if (e.by === ui.me || ui.isWatching) { tell('castle', GOOD, 'Obklíčený hrad hladoví: každou vteřinu mu ubude obránce. Vydrž!', true); note(e.x, e.y, 'Hrad hladoví', '#c9f59a', 1.3); } break;
            case 'cut':
                if (mine) { tell('cut', BAD, `Osada ${name} je odříznutá od hradu, zásoby na\u00a0${lastsFor(e.town)}\u00a0s.`, true); ping(); }
                else { me().cutFoe = (me().cutFoe || 0) + 1; if (seesIt) { tell('cut', GOOD, `Soupeři jsi odřízl osadu. Vydrž ${C.SUPPLIES}\u00a0s, pak zpustne.`, true); note(e.x, e.y, 'Odříznuto', '#c9f59a', 1.2); } } break;
            case 'starved': if (mine) tell('cut', BAD, `Osada ${name} zpustla, zásoby došly.`, true); else if (seesIt || isExplored(ui.me, e.x, e.y)) tell('cut', GOOD, 'Soupeřova odříznutá osada zpustla. Kdo k ní dojde, tomu připadne.'); break;
            case 'craft': if (mine) { const c = C.CRAFTS[e.craft]; tell(e.craft, GOOD, `${name}: ${c.name.toLowerCase()} stojí. ${c.gift}`); note(e.x, e.y, c.name, '#ffe066', 1.1); } break;
            case 'plunder': if (mine) { tell('horse', BAD, `Jezdci ti drancují osadu ${name}: berou dřevo, železo i lidi.`, true); ping(); } else if (e.by === ui.me) note(e.x, e.y, 'Kořist!', '#ffe066', 1.1); break;
            case 'place': { const place = C.PLACES[e.place.kind], word = place.name.toLowerCase(); if (mine) { tell(e.place.kind, GOOD, `Držíš ${word}. ${place.gift}`, true); note(e.x, e.y, place.name, '#ffe066', 1.25); } else if (e.from === ui.me) { tell(e.place.kind, BAD, `Přišel jsi o ${word}.`, true); ping(); } break; }
            case 'rumour': showBanner({ icon: 'chest', title: 'Zvěst o pokladu', text: `Až roztaje led, objeví se poklad ${ui.isWatching ? '' : whereIs(e)}: ${PRIZE}. Pošli tam oddíl včas, kope se ${C.TREASURE_TIME} sekund. Kliknutím uvidíš kde.`, x: e.x, y: e.y, life: 12000 }); ping(); break;
            case 'treasure': showBanner({ icon: 'chest', title: 'Poklad je tady!', text: `Kdo u něj s oddílem vydrží ${C.TREASURE_TIME} sekund bez nepřítele, bere ${PRIZE}.`, x: e.x, y: e.y }); ping(); break;
            case 'digging': if (mine) tell('chest', GOOD, 'Tvůj oddíl kope poklad.'); else { tell('chest', BAD, `${S.players[e.owner].name} kopou poklad!`, true); ping(); } break;
            case 'dug': if (mine) { tell('chest', GOOD, `Poklad je tvůj: ${PRIZE}.`, true); note(e.x, e.y, 'Poklad je tvůj!', '#ffe066', 1.5); } else tell('chest', BAD, `Poklad vykopali ${S.players[e.owner].name}.`, true); break;
            case 'trained': if (mine) tell(e.squad.kind, INFO, e.text); break;
            case 'winter': tell('snow', COLD, 'Přišla zima. Řeky a jezera se dají přejít, les neschová a mimo vlastní zemi vojáci mrznou.', true); break;
            case 'cracks': tell('snow', COLD, 'Led praská! Oddíly z něj scházejí, za chvíli roztaje.', true); break;
            case 'drowned': if (mine) { tell('snow', BAD, 'Pod oddílem se prolomil led, půlka mužů je pryč.', true); ping(); } break;
            case 'spring': {
                if (!S.isEndless && S.year > C.YEARS) break;
                tell('sun', INFO, isLastYear() ? 'Začíná poslední rok. Po zimě vyhraje, kdo má nejvíc země.' : `Led roztál, začíná ${S.year}. rok.`, true);
                const walls = C.castleMilitia(S.year), next = C.castleMilitia(S.year + 1);
                if (walls < C.castleMilitia(S.year - 1)) showBanner({ icon: 'castle', title: `${S.year}. rok: hrady slábnou`, text: `Každý hrad má teď nejvýš ${walls} obránců${isLastYear() || next === walls ? '' : `, příští rok jen ${next}`}. Kdo hrad dobude, převezme celou říši.` });
                break;
            }
            case 'holding': {
                if (S.time - heldAt < 40) break;
                heldAt = S.time;
                const need = `${Math.round(winShare() * 100)} % země`, who = S.players[e.owner].name;
                if (mine && !ui.isWatching) showBanner({ icon: 'flag', title: `Držíš ${need}!`, text: `Vydrž ${C.WIN_HOLD} sekund a vyhráváš.` });
                else showBanner({ icon: 'flag', isBad: !ui.isWatching, title: `${who} drží ${need}`, text: `Za ${C.WIN_HOLD} sekund vyhrají.${ui.isWatching ? '' : ' Dobuď nebo odřízni jim osadu, stačí je stáhnout pod hranici.'}` });
                break;
            }
            case 'defeat': {
                if (mine && !ui.isWatching) break; // tohle řekne závěrečná obrazovka
                const loser = S.players[e.owner].name, by = S.players[e.by].name;
                note(e.x, e.y, 'Hrad padl!', '#ffe066', 1.7);
                if (e.by === ui.me && !ui.isWatching) showBanner({ icon: 'castle', title: 'Dobyl jsi hrad!', text: `${loser} končí a celá jejich říše je tvoje: ${countTowns(e.count)} i s obory. Co nenavazuje na tvou zem, spoj do ${C.SUPPLIES_TAKEN} sekund s hradem, jinak to zpustne.`, x: e.x, y: e.y, life: 12000 });
                else { showBanner({ icon: 'castle', isBad: !ui.isWatching, title: `${loser} přišli o hrad`, text: `${by} ho dobyli a převzali celou jejich říši: ${countTowns(e.count)}.${ui.isWatching ? '' : ' Pozor, teď jsou silnější.'}`, x: e.x, y: e.y, life: 12000 }); ping(); }
                break;
            }
        }
    }
}

// === NÁPOVĚDA U MYŠI ===
const tradeTip = (k) => { const v = Math.round(tradeFlow(ui.me)[k]); return v ? `<div class="key">Tržiště: ${v > 0 ? '+' : '−'}${Math.abs(v)} za minutu</div>` : `<div class="key">Přebytek ${craftsOf(ui.me, 'market').length ? 'promění' : 'by proměnilo'} tržiště.</div>`; };
const RES_TIP = {
    people: () => `<b>Lidé</b><div>Rodí se na louce, kterou držíš. Vojáci zase jedí: teď jich máš ${Math.round(soldiersOf(ui.me))}.</div><div>Jdou na nové oddíly, na doplňování a na osadníky.</div>${tradeTip('people')}`,
    wood: () => `<b>Dřevo</b><div>Dává ho les na tvé zemi.</div><div>Stojí osady, obory a lučištníky, i když je jen doplňuješ.</div>${tradeTip('wood')}`,
    iron: () => `<b>Železo</b><div>Dává ho rezavá země s balvany.</div><div>Stojí jezdce, i když je jen doplňuješ, a obory osad.</div>${tradeTip('iron')}`
};
const CARD_TIP = {
    season: () => `<b>${S.year}. rok</b><div>Každý hrad má letos nejvýš ${C.castleMilitia(S.year)} obránců${!isLastYear() && C.castleMilitia(S.year + 1) < C.castleMilitia(S.year) ? `, příští rok ${C.castleMilitia(S.year + 1)}` : ''}. Kdo ho dobude, převezme celou říši.</div><div>${S.isEndless ? 'Zápas nemá limit, skončí, až zbude jediný hrad.' : 'Po čtvrté zimě vyhraje, kdo má nejvíc země.'}</div>`,
    guards: () => '<b>Posádka</b><div>Nejbližší volní kopiníci se schovají dovnitř a pomáhají bránit. Soupeř o nich neví.</div><div>Uvnitř se doplňují. Ven je pošleš tlačítkem Vybrat posádku.</div>',
    rally: () => '<b>Shromaždiště</b><div>Noví vojáci objednaní kartami dole nebo klávesami se budou objevovat tady.</div>',
    'card-town': () => `<b>Nová osada</b><div>Osadníci dojdou na místo a založí tábor, ze kterého se tvoje země pomalu rozroste.</div><div>Jen v objeveném kraji. Každá další je dražší. Shift jich založí víc za sebou.</div>`,
    'card-spear': () => `<b>Kopiníci, 24 mužů</b><div>Zastaví jízdu a nejrychleji dobývají. Lučištníci je zdálky rozstřílejí.</div><div>Pravým tlačítkem na vlastní osadu je v ní schováš jako posádku.</div>`,
    'card-bow': () => `<b>Lučištníci, 18 mužů</b><div>Střílejí na dálku, nejvíc bolí kopiníky. Osadě ubírají obránce, aniž by sami něco ztratili.</div><div>Jízda je pobije, tak je schovej za kopí. Doplnění stojí i dřevo.</div>`,
    'card-horse': () => `<b>Jezdci, 14 mužů</b><div>Rychlí. Pobijí lučištníky, přepadnou osadníky, přetrhnou spojení. Na kopí nejezdi.</div><div>U soupeřovy osady drancují: berou mu dřevo, železo i lidi. Doplnění stojí i železo.</div>`,
    'card-scout': () => `<b>Zvěd</b><div>Sám objevuje mapu a sbírá nálezy. Bez něj nemáš kde zakládat osady.</div>`
};
for (const [k, v] of Object.entries(C.CRAFTS)) CARD_TIP['craft-' + k] = () => { const no = craftRefusal(cmd.selectedTown(), ui.me, k); return `<b>${v.name}</b><div>${v.gift}</div>${no ? `<div class="bad">${no}</div>` : `<div>Hotovo za ${C.CRAFT_TIME} s. Osada může mít jen jeden obor.</div>`}`; };
export function drawTip() {
    const tip = $('tip'), el = document.elementFromPoint(mouse.x / view.ratio, mouse.y / view.ratio), key = mouse.overPanel ? el?.closest('[data-tip]')?.dataset.tip : null;
    let html = '';
    if (key) html = (RES_TIP[key] || CARD_TIP[key])?.() || '';
    else if (ui.isFounding && ui.ghost && !mouse.overPanel) html = ghostTip(ui.ghost);
    else if (!mouse.overPanel && !ui.drag && !ui.line) {
        const h = ui.hover, p = toMap(mouse.x, mouse.y), find = S.finds.find(f => Math.hypot(f.x - p.x, f.y - p.y) < 3 && isExplored(ui.me, f.x, f.y)), place = S.places.find(o => Math.hypot(o.x - p.x, o.y - 0.5 - p.y) < 4.2 && isExplored(ui.me, o.x, o.y)), t = S.treasure;
        if (find) html = `<b>${findName(find)}</b><div>${findGift(find)}</div><div>Pošli tam kohokoliv.</div>`;
        else if (t && Math.hypot(t.x - p.x, t.y - p.y) < 3.5) html = `<b>Poklad</b><div>${PRIZE}</div><div>${t.isOpen ? `Kdo u něj s oddílem vydrží ${C.TREASURE_TIME} s bez nepřítele, ten ho má.` : `Objeví se za ${clock(S.untilChange)}, až roztaje led.`}</div>`;
        else if (h?.kind && h.owner !== ui.me && !ui.isWatching) html = `<b>${C.KINDS[h.kind].name}, ${Math.ceil(h.units)} z ${fullSize(h)}</b>${COUNTERS[h.kind] ? `<div>Pošli na ně ${{ spear: 'lučištníky', bow: 'jízdu', horse: 'kopí' }[h.kind]}.</div>` : ''}`;
        else if (place && !h) html = `<b>${C.PLACES[place.kind].name}</b><div>${C.PLACES[place.kind].gift}</div><div class="${place.owner === ui.me ? 'good' : 'key'}">${place.owner === ui.me ? 'Držíš je ty.' : place.owner >= 0 ? `Drží: ${S.players[place.owner].name}. Vezmi mu osadu, ke které patří.` : 'Zatím nikomu nepatří. Založ osadu tak, aby na ně dosáhla.'}</div>`;
        else if (h && !h.kind && h.owner !== ui.me && h.owner >= 0) { const falls = (h.land + h.cuts) / openCells; html = `<b>${townName(h)}${h.isCastle ? '' : ', ' + LEVELS[levelOf(h)]}</b><div class="${h.cuts > 0.01 * openCells ? 'key' : ''}">${h.isCastle ? `Letos má nejvýš ${C.castleMilitia(S.year)} obránců. Když ho dobudeš, převezmeš celou říši.` : `Když padne, soupeř přijde o ${percent(falls)} mapy.`}</div>`; }
    }
    set(tip, html); tip.hidden = !html;
    if (!html) return;
    const x = mouse.x / view.ratio, y = mouse.y / view.ratio, w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = Math.min(innerWidth - w - 8, x + 18) + 'px'; tip.style.top = Math.max(8, key ? y - h - 18 : Math.min(innerHeight - h - 8, y + 16)) + 'px';
}
function ghostTip(g) {
    if (g.refusal) return `<b class="bad">Tady to nejde</b><div>${g.refusal}</div>`;
    const soils = [[g.soil.meadow, 'louka', 'people'], [g.soil.forest, 'les', 'wood'], [g.soil.ore, 'ložisko železa', 'iron']].filter(([n], k) => n > (k === 2 ? 8 : 60)).map(([n, name, icon]) => `${svg(icon)} ${name}${icon === 'iron' ? '' : ' ' + percent(n / openCells)}`);
    const special = g.places.filter(p => isExplored(ui.me, p.x, p.y)).map(p => `<div class="key">${svg(p.kind)} Zabere vzácné místo: ${C.PLACES[p.kind].name.toLowerCase()}</div>`).join('');
    const isDark = g.unknown > 0.15 * (g.gain + g.unknown); // co ještě nikdo neviděl, se jen přizná
    return `<b>Nová osada: +${percent(g.gain / openCells)}${isDark ? ` až ${percent((g.gain + g.unknown) / openCells)}` : ''} mapy</b><div>${soils.join(' &nbsp; ')}</div>` + (isDark ? '<div class="dim">Část okolí ještě neznáš, proto takový rozptyl.</div>' : '') + special + (g.joins ? '<div class="good">Naváže na tvou zemi.</div>' : `<div class="bad">Na tvou zemi zatím nedosáhne. Bez spojení vydrží ${C.SUPPLIES_NEW} s.</div>`) + (g.price ? `<div class="bad">${g.price}</div>` : '');
}
