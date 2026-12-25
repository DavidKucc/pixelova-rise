// js/modules/multiplayer.js
// Síťová hra (v239): celou hru počítá jeden prohlížeč, hostitel. Ostatní mu posílají jen povely
// a několikrát za sekundu od něj dostanou stav, který plynule vykreslí. O ničem sami nerozhodují,
// takže se hry nemůžou rozejít.
//
// lobbies/{id}/world/start  číslo mapy a hráči; každý si z toho postaví stejný svět
// lobbies/{id}/world/now    stav hry, NET_RATE krát za sekundu
// lobbies/{id}/world/full   barva země a majitelé budov, jednou za NET_FULL_INTERVAL sekund
// lobbies/{id}/actions      povely hráčů, hostitel je po převzetí maže
console.log('[DEBUG] multiplayer.js loaded v=240');

import { db } from '../firebase-config.js?v=240';
import { ref, get, set, push, remove, onValue, onChildAdded, onDisconnect } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-database.js";
import * as C from './config.js?v=240';
import * as G from './grid.js?v=240';
import { gameState } from './state.js?v=240';
import { placeArmy } from './armies.js?v=240';
import { nextWaypoint } from './paths.js?v=240';
import { logMessage, updateUI, updateExpeditionsPanel, updateActionPanel } from './ui.js?v=240';
import { launchExpedition, redirectExpedition, splitExpedition, toggleHold, captureStructure, buyUnits, revealAlong, revealArrival, revealMapAround, advanceGame } from './game.js?v=240';
import { forfeit, closeMatch } from './match.js?v=240';
import { packLand, unpackLand } from './territory.js?v=240';
import { worldHash } from './world.js?v=240';
import { removeFallenGuards } from './guards.js?v=240';
import { knownVeins } from './vein.js?v=240';

// Verze hry je číslo za ?v= v adrese tohoto souboru
const VERSION = new URL(import.meta.url).searchParams.get('v');

const HOLDING = 1, ARRIVED = 2, BLOCKED = 4, GARRISON = 8, COVERED = 16;
const EVENT_LIFETIME = 3; // tak dlouho se zpráva posílá znovu, kdyby ji někdo napoprvé nedostal

const playerList = () => Object.values(gameState.players).sort((a, b) => a.index - b.index);
const playerAt = (index) => playerList().find(p => p.index === index);
const path = (rest) => ref(db, `lobbies/${gameState.currentLobbyId}/${rest}`);

/** Jsem v síťové hře, kterou počítá někdo jiný? */
export function isClient() {
    return !!gameState.currentLobbyId && !gameState.isHost;
}

let start = null;    // domluvená hra: číslo, verze, mapa a hráči
let isOnline = true; // má tenhle prohlížeč spojení s databází?

// Když databáze zápis odmítne, ať se to hráč dozví a hra se tiše nezasekne
let isRefused = false;
function reportRefusal(error) {
    if (!isRefused) logMessage(`Databáze odmítla zápis (${error.message}). Ostatní hráči tvoje tahy neuvidí.`, 'warn');
    isRefused = true;
}

function send(rest, data) {
    set(path(rest), JSON.stringify(data)).catch(reportRefusal);
}

// === DOMLUVA NA MAPĚ A HRÁČÍCH ===

/** Hostitel vylosuje mapu a určí, kdo hraje. */
export async function announceStart() {
    const lobby = (await get(path('players'))).val() || {};
    const others = Object.keys(lobby).filter(id => id !== gameState.myPlayerId).sort();
    const players = {};
    [gameState.myPlayerId, ...others].slice(0, C.MAX_PLAYERS).forEach(id => {
        players[id] = { name: String(lobby[id]?.name ?? '').trim().slice(0, 15).trim() || 'Hráč' };
    });
    // v240: S prázdným čtvrtým rohem vyhrával prostřední ze tří hráčů jen 12 % zápasů, oba sousedé
    // se totiž měli kam v klidu rozpínat. Obsadí ho počítač.
    if (Object.keys(players).length === 3) players.ai_1 = { name: 'Počítač' };
    start = {
        token: gameState.sessionToken, version: VERSION, hostId: gameState.myPlayerId,
        seed: Math.floor(Math.random() * 4294967296), players
    };
    // Přepíše celý uzel, ať v něm nezůstane stav z minulé hry
    await set(path('world'), { start: JSON.stringify(start) });
    return start;
}

/** Ostatní na to počkají. Když se k hostiteli přidat nejde, vyhodí chybu s vysvětlením. */
export async function awaitStart() {
    start = await new Promise((resolve, reject) => {
        let stop = null, isDone = false;
        const finish = (settle, value) => {
            if (isDone) return;
            isDone = true;
            clearTimeout(timer);
            stop?.();
            settle(value);
        };
        const timer = setTimeout(() => finish(reject, new Error('Hostitel neposlal mapu. Nejspíš hraje starší verzi hry, obnovte oba stránku (Ctrl+F5).')), C.NET_START_WAIT * 1000);
        stop = onValue(path('world/start'), (snapshot) => {
            const data = snapshot.exists() ? JSON.parse(snapshot.val()) : null;
            if (data?.token === gameState.sessionToken) finish(resolve, data); // mapa z minulé hry se přeskočí
        });
        if (isDone) stop(); // Firebase umí zavolat posluchače dřív, než vrátí jeho odhlášení
    });
    if (start.version !== VERSION) throw new Error(`Hostitel hraje verzi ${start.version}, ty máš ${VERSION}. Obnovte oba stránku (Ctrl+F5).`);
    if (!start.players[gameState.myPlayerId]) throw new Error('Tahle hra už běží nebo je plná.');
    gameState.hostId = start.hostId;
    return start;
}

/** Volá se, až je svět postavený. */
export function startNetwork() {
    if (!gameState.currentLobbyId) return;
    if (gameState.isHost) startHosting();
    else startFollowing();
}

// === ZPRÁVY DO HERNÍHO LOGU ===

let events = [], eventNo = 0;

function addEvent(...data) {
    events.push({ no: ++eventNo, at: clock, data });
}

/** Napíše zprávu jednomu hráči, ať sedí u kteréhokoli počítače. */
export function tell(playerId, message, type = 'info') {
    if (playerId === gameState.myPlayerId) logMessage(message, type);
    else if (gameState.currentLobbyId && gameState.players[playerId]) addEvent('say', gameState.players[playerId].index, message, type);
}

export function tellAll(message, type = 'info') {
    Object.keys(gameState.players).forEach(id => tell(id, message, type));
}

// === HOSTITEL ===

let clock = 0;                   // čas simulace v sekundách
let steppedAt = 0;               // kdy proběhl poslední krok hry
let sendTimer = 0, fullTimer = 0, sentNo = 0, isUrgent = false;
let awaited = new Set(), startedAt = 0;
let present = null;              // kdo je právě připojený k lobby
const sentOwners = new Map();    // budova -> majitel, o kterém už ostatní vědí
const missingSince = new Map();  // hráč -> kdy mu vypadlo spojení

function startHosting() {
    awaited = new Set(playerList().filter(p => p.type === 'human' && p.id !== gameState.myPlayerId).map(p => p.id));
    startedAt = performance.now();
    tellAll('Čeká se, až se hra načte všem hráčům…');
    if (playerList().some(p => p.type === 'ai')) tellAll('Hrajete ve třech, čtvrtý roh proto obsadil počítač.');
    logMessage('Hru počítá tvůj prohlížeč. Nech tuhle kartu otevřenou, jinak skončí všem.', 'warn');

    const seen = new Set();
    onChildAdded(path('actions'), (snapshot) => {
        if (seen.has(snapshot.key)) return;
        seen.add(snapshot.key);
        remove(path(`actions/${snapshot.key}`));
        execute(snapshot.val());
    });
    onValue(path('players'), (snapshot) => { present = new Set(Object.keys(snapshot.val() || {})); });

    // Po hostiteli nemá v databázi nic zůstat, server to po ztrátě spojení uklidí sám.
    // Když se hostitel vrátí, oznámí hru znovu a ostatním pošle úplný stav.
    onValue(ref(db, '.info/connected'), (snapshot) => {
        isOnline = !!snapshot.val();
        if (!isOnline) return;
        ['world', 'actions', 'status'].forEach(rest => onDisconnect(path(rest)).remove());
        if (gameState.matchOver) return;
        send('world/start', start);
        set(path('status'), 'started_' + start.token).catch(reportRefusal);
        fullTimer = Infinity;
    });

    // Schovaná karta nebo zakryté okno nekreslí a časovače v nich prohlížeč brzdí. Hra ostatních
    // ale stát nesmí, takže když snímky nechodí, pohání ji časovač z workeru.
    const code = new Blob(['setInterval(() => postMessage(0), 100)'], { type: 'text/javascript' });
    new Worker(URL.createObjectURL(code)).onmessage = () => {
        if (performance.now() - steppedAt > 90) advanceGame(performance.now());
    };
}

/** Čeká hostitel ještě, až se všem načte mapa? */
export function isWaitingForPlayers() {
    if (awaited.size === 0) return false;
    if (performance.now() - startedAt < C.NET_START_WAIT * 1000) return true;
    awaited.clear();
    tellAll('Někomu se hra nenačetla, začíná se bez čekání.', 'warn');
    return false;
}

const isCell = (x, y) => Number.isInteger(x) && Number.isInteger(y) && G.inBounds(x, y);

const COMMANDS = {
    hello: (id) => {
        if (awaited.delete(id) && awaited.size === 0) tellAll('Všichni jsou připojení, hra začíná!', 'win');
    },
    launch: (id, x, y, units) => { if (isCell(x, y) && Number.isInteger(units) && units >= 1) launchExpedition(id, x, y, units); },
    redirect: (id, expId, x, y) => { if (isCell(x, y)) redirectExpedition(id, expId, x, y); },
    split: (id, expId, x, y, percent) => { if (isCell(x, y) && percent > 0 && percent < 100) splitExpedition(id, expId, x, y, percent); },
    hold: (id, expId) => toggleHold(id, expId),
    capture: (id, structId) => captureStructure(id, structId),
    buy: (id, count) => buyUnits(id, count)
};

// Povely můžou přijít poškozené nebo podvržené, proto se kontroluje úplně všechno
function execute(command) {
    if (!command || command.token !== gameState.sessionToken || gameState.matchOver) return;
    const player = gameState.players[command.by];
    if (!player || player.defeated || player.type !== 'human' || !Object.hasOwn(COMMANDS, command.name)) return;
    let args;
    try { args = JSON.parse(command.args); } catch { return; }
    if (!Array.isArray(args)) return;
    COMMANDS[command.name](player.id, ...args);
    isUrgent = true;
}

/** Kdo ztratil spojení a do NET_LEAVE_TIME sekund se nevrátí, ten prohrál. */
function checkPresence() {
    if (!present) return;
    for (const player of playerList()) {
        if (player.id === gameState.myPlayerId || player.type !== 'human' || player.defeated) continue;
        if (present.has(player.id)) {
            if (missingSince.delete(player.id)) tellAll(`Hráč ${player.name} je zpátky.`);
            continue;
        }
        if (!missingSince.has(player.id)) {
            missingSince.set(player.id, performance.now());
            tellAll(`Hráč ${player.name} ztratil spojení. Když se do ${C.NET_LEAVE_TIME} sekund nevrátí, prohrává.`, 'warn');
        } else if (performance.now() - missingSince.get(player.id) > C.NET_LEAVE_TIME * 1000) {
            missingSince.delete(player.id);
            forfeit(player.id);
        }
    }
}

/** Pošle ostatním stav hry. Volá se po každém kroku simulace, naposledy v tom, kterým zápas skončil. */
export function publish(dt) {
    if (!gameState.currentLobbyId || !gameState.isHost) return;
    steppedAt = performance.now();
    clock += dt;
    sendTimer += dt;
    fullTimer += dt;
    // Na povel se odpovídá skoro hned, jinak stačí pravidelný interval
    if (sendTimer < (isUrgent ? 0.1 : 1 / C.NET_RATE) && !gameState.matchOver) return;
    // Bez spojení by se stavy hromadily a po návratu odeslaly všechny najednou. Výsledek zápasu ale dorazit musí.
    if (!isOnline && !gameState.matchOver) return;
    sendTimer = 0;
    isUrgent = false;
    checkPresence();
    send('world/now', packNow());
    // v240: Až po zprávě o konci zápasu, jinak by si ostatní do výsledné mapy ještě kousek domalovali
    if (fullTimer >= C.NET_FULL_INTERVAL || gameState.matchOver) {
        fullTimer = 0;
        send('world/full', packFull());
    }
}

const round1 = (v) => Math.round(v * 10) / 10;

function packNow() {
    const progress = [];
    G.forEachStructure((struct, handle) => {
        const code = struct.ownerId ? G.playerCode(struct.ownerId) : 0;
        if ((sentOwners.get(handle) ?? 0) !== code) {
            sentOwners.set(handle, code);
            addEvent('own', handle, code);
        }
        if (struct.capture) progress.push([handle, 0, gameState.players[struct.capture.by].index, round1(struct.capture.time)]);
        if (struct.siege) progress.push([handle, 1, gameState.players[struct.siege.by].index, round1(struct.siege.time)]);
    });
    events = events.filter(e => clock - e.at < EVENT_LIFETIME);

    const armies = [];
    for (const player of playerList()) {
        for (const e of player.activeExpeditions) {
            const flags = (e.isHolding ? HOLDING : 0) | (e.arrived ? ARRIVED : 0) | (e.blocked ? BLOCKED : 0)
                | (e.garrison ? GARRISON : 0) | (e.standing >= C.FOREST_COVER_AFTER ? COVERED : 0);
            armies.push([e.id, player.index, round1(e.x), round1(e.y), Math.ceil(e.unitsLeft), Math.ceil(e.initialUnits),
                e.targetX, e.targetY, flags, Math.round((e.dug || 0) * 100), Math.round(e.progress * 100)]);
        }
    }
    return {
        // Čas se zaokrouhluje dolů, jinak by ostatní viděli žílu otevřenou o chvilku dřív než hostitel
        no: ++sentNo, clock: Math.round(clock * 100) / 100, time: Math.floor(gameState.matchTime * 10) / 10, over: gameState.matchOver,
        players: playerList().map(p => [Math.floor(p.gold), p.units, p.income, p.points, p.land, p.defeated ? 1 : 0]),
        armies, guards: gameState.guards.posts.map(e => Math.max(0, Math.ceil(e.unitsLeft))),
        progress, veins: knownVeins().map(v => [gameState.veins.indexOf(v), Math.ceil(v.gold), v.miner ? gameState.players[v.miner].index : -1]),
        events: events.map(e => [e.no, ...e.data])
    };
}

function packFull() {
    const owners = [];
    G.forEachStructure((struct, handle) => { if (struct.ownerId) owners.push([handle, G.playerCode(struct.ownerId)]); });
    return { hash: worldHash(), eventNo, owners, land: packLand() };
}

// === OSTATNÍ HRÁČI ===

/**
 * V síťové hře pošle povel hostiteli a vrátí true. V lokální hře a u hostitele vrátí false,
 * povel se pak provede rovnou.
 */
export function askHost(name, ...args) {
    if (!isClient()) return false;
    if (!isHostGone) push(path('actions'), { by: gameState.myPlayerId, token: gameState.sessionToken, name, args: JSON.stringify(args) }).catch(reportRefusal);
    return true;
}

let latest = null;       // poslední stav od hostitele
let shownClock = 0;      // který okamžik hry se zrovna ukazuje
let lastEventNo = 0, heardAt = 0, isHostSilent = false, isHostGone = false;

function startFollowing() {
    heardAt = performance.now();
    onValue(path('world/now'), (snapshot) => { if (snapshot.exists()) receiveNow(JSON.parse(snapshot.val())); });
    onValue(path('world/full'), (snapshot) => { if (snapshot.exists()) receiveFull(JSON.parse(snapshot.val())); });
    onValue(path('players'), (snapshot) => { isHostGone = !Object.hasOwn(snapshot.val() || {}, gameState.hostId); });
    gameState.logicIntervals.push(setInterval(checkHost, 1000));
    askHost('hello');
}

function receiveNow(data) {
    if (gameState.matchOver || (latest && data.no <= latest.no)) return;
    latest = data;
    heardAt = performance.now();
    isHostSilent = false;
    gameState.matchTime = data.time;

    playerList().forEach((player, i) => {
        const [gold, units, income, points, land, defeated] = data.players[i];
        Object.assign(player, { gold, units, income, points, land, defeated: defeated === 1 });
    });
    receiveArmies(data);

    let hasFallen = false;
    gameState.guards.posts.forEach((e, i) => {
        if (e.unitsLeft > 0 && data.guards[i] === 0) hasFallen = true;
        e.unitsLeft = data.guards[i];
    });
    if (hasFallen) removeFallenGuards();

    const veins = new Map(data.veins.map(([i, ...rest]) => [gameState.veins[i], rest]));
    gameState.veins.forEach(vein => {
        if (data.time < vein.opensAt) return;
        const [gold, miner] = veins.get(vein) || [0, -1]; // co hostitel neposlal, je vytěžené nebo zavřené
        vein.gold = gold;
        vein.miner = miner < 0 ? null : playerAt(miner).id;
    });

    gameState.structures.forEach(struct => { struct.capture = struct.siege = null; });
    data.progress.forEach(([handle, isSiege, by, time]) => {
        G.getStructureByHandle(handle)[isSiege ? 'siege' : 'capture'] = { by: playerAt(by).id, time };
    });
    data.events.forEach(([no, kind, ...rest]) => {
        if (no <= lastEventNo) return;
        lastEventNo = no;
        if (kind === 'own') changeOwner(...rest);
        else if (rest[0] === gameState.players[gameState.myPlayerId].index) logMessage(rest[1], rest[2]);
    });
    updateUI();
    gameState.needsRedraw = true;
    if (data.over) closeMatch(data.over);
}

function receiveArmies(data) {
    const known = new Map();
    const me = gameState.players[gameState.myPlayerId], countBefore = me.activeExpeditions.length;
    playerList().forEach(p => {
        p.activeExpeditions.forEach(e => known.set(e.id, e));
        p.activeExpeditions = [];
    });
    data.armies.forEach(([id, index, x, y, unitsLeft, initialUnits, targetX, targetY, flags, dug, progress]) => {
        const player = playerAt(index);
        const exp = known.get(id) || { id, x, y, track: [] };
        const wasArrived = exp.arrived, last = exp.track[exp.track.length - 1] || { x, y };
        Object.assign(exp, {
            unitsLeft, initialUnits, targetX, targetY, dug: dug / 100, progress: progress / 100,
            isHolding: (flags & HOLDING) !== 0, arrived: (flags & ARRIVED) !== 0, blocked: (flags & BLOCKED) !== 0,
            garrison: (flags & GARRISON) !== 0, standing: flags & COVERED ? C.FOREST_COVER_AFTER : 0
        });
        exp.track.push({ clock: data.clock, x, y });
        if (exp.track.length > 8) exp.track.shift();
        player.activeExpeditions.push(exp);
        // Mlhu si každý odkrývá sám, i když má zrovna schovanou kartu
        if (player === me) {
            revealAlong(player.id, last.x, last.y, x, y, unitsLeft);
            if (exp.arrived && !wasArrived) revealArrival(player.id, exp);
        }
    });
    gameState.selectedExpeditionIds = gameState.selectedExpeditionIds.filter(id => me.activeExpeditions.some(e => e.id === id));
    if (me.activeExpeditions.length !== countBefore) updateExpeditionsPanel();
}

function changeOwner(handle, code) {
    const struct = G.getStructureByHandle(handle), owner = code ? playerAt(code - 1) : null;
    struct.ownerId = owner ? owner.id : null;
    struct.type = (owner ? 'owned_' : '') + struct.type.replace('owned_', '');
    if (owner) struct.data.drafted = true; // vojáky z vesnice dostal její první majitel
    if (struct.ownerId === gameState.myPlayerId) {
        const { x, y } = G.centreOf(struct);
        revealMapAround(x, y, struct.data.reveal_radius || 5, owner.id);
    }
    updateActionPanel();
}

function receiveFull(data) {
    if (gameState.matchOver?.reason === 'network') return; // skončil jsem dřív než hostitel
    if (data.hash !== worldHash()) {
        endHere('Tvoje mapa se liší od mapy hostitele. Nejspíš máte každý jinou verzi hry, obnovte oba stránku (Ctrl+F5).');
        return;
    }
    // Po výpadku spojení může přijít až po novějších zprávách o budovách, ty pak platí víc
    if (data.eventNo >= lastEventNo) {
        const owners = new Map(data.owners);
        G.forEachStructure((struct, handle) => {
            const code = owners.get(handle) || 0;
            if (code !== (struct.ownerId ? G.playerCode(struct.ownerId) : 0)) changeOwner(handle, code);
        });
    }
    unpackLand(data.land);
    gameState.needsRedraw = true;
}

/** Posune armády tam, kde byly podle hostitele před chvilkou. Díky zpoždění je pohyb plynulý. */
export function followHost(dt) {
    if (!latest) return false;
    const wanted = latest.clock - C.NET_DELAY;
    shownClock += dt;
    // Malý rozdíl se dožene nenápadně, velký (třeba po schované kartě) skokem
    const off = wanted - shownClock;
    shownClock += Math.abs(off) > 1.5 ? off : off * Math.min(1, dt);

    let movedAny = false;
    for (const player of playerList()) {
        for (const exp of player.activeExpeditions) {
            const { track } = exp;
            let i = track.length - 1;
            while (i > 0 && track[i - 1].clock >= shownClock) i--;
            const to = track[i], from = track[Math.max(0, i - 1)];
            const t = to.clock > from.clock ? Math.max(0, Math.min(1, (shownClock - from.clock) / (to.clock - from.clock))) : 1;
            const x = from.x + (to.x - from.x) * t, y = from.y + (to.y - from.y) * t;
            if (x !== exp.x || y !== exp.y) {
                placeArmy(exp, x, y);
                movedAny = true;
            }
            // Kudy půjde, si klient dopočítá sám, a jen u armád, kterým trasu kreslí
            if (gameState.selectedExpeditionIds.includes(exp.id) && !exp.arrived && !exp.isHolding) nextWaypoint(exp);
        }
    }
    return movedAny;
}

function checkHost() {
    const silence = (performance.now() - heardAt) / 1000;
    if (gameState.matchOver || silence < C.NET_SILENCE) return;
    if (!isHostSilent) {
        isHostSilent = true;
        logMessage('Hostitel neodpovídá, čeká se, jestli se vrátí…', 'warn');
    }
    if (silence > C.NET_LEAVE_TIME || isHostGone) endHere('Hostitel odešel nebo ztratil spojení, hra proto skončila.');
}

function endHere(message) {
    remove(path(`players/${gameState.myPlayerId}`)); // ať na mě hostitel nečeká, kdyby se vrátil
    if (isHostGone) remove(path('actions'));         // povely odeslané po jeho odchodu už nikdo nepřevezme
    closeMatch({ winnerId: null, reason: 'network', message, time: gameState.matchTime, standings: [] });
}
