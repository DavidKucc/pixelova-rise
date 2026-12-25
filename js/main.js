import { db } from './firebase-config.js?v=240';
import { ref, set, push, onValue, onDisconnect, remove } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-database.js";
import { initGame } from './modules/game.js?v=240';
import { attachEventListeners } from './modules/input.js?v=240';
import { announceStart, awaitStart } from './modules/multiplayer.js?v=240';

window.attachEventListeners = attachEventListeners;

import { gameState } from './modules/state.js?v=240';

let playerFirebaseRef = null;   // můj zápis v lobby, jeho klíč je zároveň moje ID ve hře
let playerIsReady = false;
let startedToken = null;        // číslo hry, kterou jsem odstartoval já (pak jsem její hostitel)
let lobbyPlayers = {};
const lobbyListeners = [];      // odhlášení posluchačů, které lobby po startu hry nepotřebuje

// Funkce pro detekci parametrů v URL při načtení
// Spustit kontrolu URL při startu
document.addEventListener('DOMContentLoaded', () => {
    console.log("[INIT] main.js (v176) - Připravuji hru.");

    // INTELIGENTNÍ RESTART (v176)
    // Pokud byl v minulé relaci (před F5) spuštěná hra, chceme zpět do menu a čisté URL.
    // Pokud ale přicházíme přes pozvánku a hra ještě neběžela, URL necháme na pokoji.
    const lastGame = sessionStorage.getItem('pixel_game_active');

    if (lastGame && lastGame === new URLSearchParams(window.location.search).get('lobby')) {
        console.log("[INIT] Detekován F5 během hry - vracím do hlavního menu.");
        const url = new URL(window.location);
        url.search = '';
        window.history.replaceState({}, '', url);
        sessionStorage.removeItem('pixel_game_active');
    }

    checkUrlParams();
});

function checkUrlParams() {
    const params = new URLSearchParams(window.location.search);
    if (params.get('mode') === 'online' && params.get('lobby')) {
        gameState.currentLobbyId = params.get('lobby');

        // Změna UI hlavního menu pro připojujícího se hráče
        const titleEl = document.querySelector('#main-menu h1');
        if (titleEl) titleEl.textContent = 'Připojuješ se k bitvě!';

        const startBtn = document.getElementById('start-game-btn');
        if (startBtn) {
            startBtn.innerHTML = '🛡️ Vstoupit do Lobby';
            startBtn.style.background = '#1976D2';
        }

        // Pokud klikne na start v tomto módu, rovnou ho to hodí do lobby po vyplnění jména
        console.log("[DEBUG] Detekována pozvánka do lobby:", gameState.currentLobbyId);
    }
}
window.showScreen = function (screenId) {
    document.querySelectorAll('.menu-screen').forEach(s => s.style.display = 'none');
    document.getElementById('game-ui').style.display = 'none'; // pro jistotu vždy skrýt hru

    const target = document.getElementById(screenId);
    if (target) {
        if (screenId === 'game-ui') {
            target.style.display = 'flex'; // nebo formát, jaký používá hra (ve stylech se ukazuje normálně jako flex/block)
        } else {
            target.style.display = 'flex';
        }
    }

    if (screenId === 'lobby-screen') {
        const name = document.getElementById('player-nickname').value.trim();
        document.getElementById('display-nickname').textContent = name;
        document.getElementById('current-player-name').textContent = name;

        // Připojit do Firebase lobby
        joinFirebaseLobby(name);
    }
};

// Funkce pro připojení do Firebase databáze
function joinFirebaseLobby(nickname) {
    if (playerFirebaseRef) return;

    if (!gameState.currentLobbyId) {
        // Pokud zakládáme novou hru, vygenerujeme ID
        gameState.currentLobbyId = "lobby_" + Math.random().toString(36).substr(2, 9);
        // Upravit URL v prohlížeči bez reloadu
        const newUrl = window.location.origin + window.location.pathname + `?mode=online&lobby=${gameState.currentLobbyId}`;
        window.history.replaceState({ path: newUrl }, '', newUrl);
    }
    const lobby = `lobbies/${gameState.currentLobbyId}`;

    // Přiřadit si rovnou svůj vlastní klíč jako ID do hry
    playerFirebaseRef = push(ref(db, `${lobby}/players`));
    gameState.myPlayerId = playerFirebaseRef.key;
    console.log(`[LOBBY] Moje unikátní ID hráče je: ${gameState.myPlayerId}`);

    // Zapsat se mezi hráče. v239: A znovu po každém výpadku spojení, protože při něm nás server smaže.
    onValue(ref(db, '.info/connected'), (snapshot) => {
        if (!snapshot.val() || !playerFirebaseRef || gameState.matchOver) return;
        onDisconnect(playerFirebaseRef).remove();
        set(playerFirebaseRef, { name: nickname, ready: playerIsReady, lastSeen: Date.now() })
            .catch(error => showLobbyNotice(`Do lobby se nejde připojit: ${error.message}`));
    });

    // Poslouchat změny v lobby a aktualizovat UI
    lobbyListeners.push(onValue(ref(db, `${lobby}/players`), (snapshot) => {
        lobbyPlayers = snapshot.val() || {};
        updateLobbyUI();
    }));

    // POSLOUCHAT START HRY (od hostitele nebo synchronizovaně)
    lobbyListeners.push(onValue(ref(db, `${lobby}/status`), (snapshot) => {
        const val = snapshot.val();
        const isRunning = typeof val === 'string' && val.startsWith('started_');
        showLobbyNotice(isRunning ? 'V téhle bitvě se už hraje. Počkej, až skončí, nebo založ novou.' : 'Čekání na protihráče...');

        // Záchrana proti starým událostem Ghost-Lobby:
        // Hráč nesmí spustit hru, pokud sám ještě nepotvrdil Ready.
        if (!isRunning || !playerIsReady) return;
        gameState.sessionToken = val.split('_')[1];
        gameState.isHost = gameState.sessionToken === startedToken;
        startGameLocally();
    }));
} // Konec funkce joinFirebaseLobby

function showLobbyNotice(text) {
    document.getElementById('lobby-notice').textContent = text;
}

// v239: Kdo odejde z lobby do lokální hry, nesmí ho start bitvy přetáhnout zpátky
function leaveLobby() {
    lobbyListeners.splice(0).forEach(stop => stop());
    if (playerFirebaseRef) remove(playerFirebaseRef);
    playerFirebaseRef = null;
    gameState.currentLobbyId = null;
}

// Tuto funkci volá hráč pro změnu stavu Ready
window.toggleReady = function () {
    if (!playerFirebaseRef) return;
    playerIsReady = !playerIsReady;
    const btn = document.getElementById('ready-btn');
    btn.textContent = playerIsReady ? 'Unready' : 'Ready';
    btn.classList.toggle('ready-active', playerIsReady);

    set(ref(db, `lobbies/${gameState.currentLobbyId}/players/${playerFirebaseRef.key}/ready`), playerIsReady);
};

// Tuto funkci volá hostitel kliknutím na "Start" v Lobby
window.hostStartGame = function () {
    if (!gameState.currentLobbyId || !gameState.isHost) return;

    // Kontrola zda jsou všichni ready (i hostitel)
    if (!Object.values(lobbyPlayers).every(p => p.ready)) {
        alert('Všichni hráči musí být Ready před startem!');
        return;
    }
    // Číslo hry odpálí onValue všem hráčům
    startedToken = Date.now().toString();
    set(ref(db, `lobbies/${gameState.currentLobbyId}/status`), 'started_' + startedToken);
};

async function startGameLocally() {
    console.log("HRA STARTUJE!");

    window.showScreen('loading-screen');

    // Místo prázdného booleanu potřebujeme seznam hráčů
    let playersData = null, seed = null;

    if (gameState.currentLobbyId) {
        // ONLINE HRA - Kdo hraje a na jaké mapě, určí hostitel (v239)
        lobbyListeners.splice(0).forEach(stop => stop());
        try {
            ({ players: playersData, seed } = gameState.isHost ? await announceStart() : await awaitStart());
        } catch (error) {
            alert(error.message);
            window.location.href = window.location.pathname; // do menu, bez odkazu na lobby
            return;
        }
    } else {
        // LOKÁLNÍ HRA - Vytvoříme si falešná data pouze se sebou
        const me = 'local_player';
        gameState.myPlayerId = me;
        gameState.isHost = true;
        // v233: Lokální hra má skutečného AI soupeře (dřív byl na mapě jen hráč sám)
        const nick = document.getElementById('player-nickname')?.value.trim();
        playersData = {
            [me]: { name: nick || "Lokální Hráč", ready: true },
            ai_1: { name: "AI Soupeř", ready: true }
        };
    }

    // Inicializace hry je nyní asynchronní
    await initGame(gameState.isHost, gameState.myPlayerId, gameState.currentLobbyId, playersData, seed);

    // Označíme, že hra aktivně běží (pro budoucí F5 restart)
    sessionStorage.setItem('pixel_game_active', gameState.currentLobbyId || 'local');

    // Vynutit vykreslení ihned, co se ukáže panel
    if (gameState) gameState.needsRedraw = true;
}

function updateLobbyUI() {
    const listEl = document.getElementById('lobby-players-list');
    listEl.innerHTML = '';

    // Klíče jdou po sobě podle času připojení. v239: Hostitelem je nejstarší hráč v lobby, takže
    // když zakladatel odejde, převezme to další a lobby nezůstane bez tlačítka Start.
    const keys = Object.keys(lobbyPlayers).sort();
    const allReady = keys.every(key => lobbyPlayers[key].ready);
    gameState.isHost = keys[0] === playerFirebaseRef.key;

    keys.forEach(key => {
        const p = lobbyPlayers[key];
        const isMe = (key === playerFirebaseRef.key);

        const item = document.createElement('div');
        item.className = 'lobby-player-item' + (isMe ? ' current-player' : '');
        item.style.color = p.ready ? '#4caf50' : '#ff9800';

        // Přezdívku píše cizí člověk, takže jen jako text, ne HTML
        const dot = document.createElement('span'), name = document.createElement('span'), state = document.createElement('span');
        dot.className = `status-dot ${p.ready ? 'online' : 'away'}`;
        name.textContent = ` ${p.name} ${isMe ? ' (Ty)' : ''}`;
        state.textContent = p.ready ? '[READY]' : '[ČEKÁ]';
        state.style.cssText = 'font-size: 0.8em; margin-left: 10px;';
        item.append(dot, name, state);
        listEl.appendChild(item);
    });

    // SPRÁVA TLAČÍTKA START
    const startBtn = document.getElementById('start-online-game-btn');
    if (startBtn) {
        startBtn.style.display = gameState.isHost ? 'block' : 'none';
        // Tlačítko start je aktivní jen když jsou všichni Ready (včetně hostitele) a jsou aspoň 2
        startBtn.disabled = !allReady || keys.length < 2;
        startBtn.style.opacity = startBtn.disabled ? '0.5' : '1';
    }
}

// Listenery pro hlavní menu
document.getElementById('start-game-btn').addEventListener('click', () => {
    const nickInput = document.getElementById('player-nickname');
    const nickname = nickInput.value.trim();

    if (!nickname) {
        nickInput.classList.add('error');
        setTimeout(() => nickInput.classList.remove('error'), 1000);
        return;
    }

    nickInput.classList.remove('error');
    document.getElementById('display-nickname').textContent = nickname;

    // Pokud jsme přišli přes online link, jdeme rovnou do lobby (pokud nejsme na localhostu)
    const params = new URLSearchParams(window.location.search);
    const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

    if (params.get('mode') === 'online' && !isLocal) {
        gameState.currentLobbyId = params.get('lobby'); // Uložit ID z linku pro join
        window.showScreen('lobby-screen');
    } else {
        window.showScreen('mode-selection');
    }
});

// Volba Lokální hry
document.getElementById('local-mode-btn').addEventListener('click', () => {
    document.getElementById('mode-selection').style.display = 'none';
    leaveLobby(); // i ID z odkazu na bitvu, jinak by se spustila online hra
    startGameLocally();
});

// Volba Online hry
document.getElementById('online-mode-btn').addEventListener('click', () => {
    const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

    if (isLocal) {
        alert('⚠️ Online mód není v lokální testovací verzi dostupný.\n\nAbys mohl hrát online, musíš hru nahrát na web (třeba GitHub Pages), nebo počkat na dokončení backendu.');
        return;
    }

    window.showScreen('lobby-screen');
});

// Logika pro kopírování odkazu do lobby
document.getElementById('copy-lobby-btn').addEventListener('click', async () => {
    const btn = document.getElementById('copy-lobby-btn');
    // Použijeme aktuální URL, která už obsahuje lobbyID
    const lobbyUrl = window.location.href;

    try {
        await navigator.clipboard.writeText(lobbyUrl);
        const originalText = btn.textContent;
        btn.textContent = '✅ Odkaz zkopírován!';
        btn.classList.add('copied');

        setTimeout(() => {
            btn.textContent = originalText;
            btn.classList.remove('copied');
        }, 2000);
    } catch (err) {
        console.error('Selhalo kopírování: ', err);
        alert('Odkaz pro pozvání: ' + lobbyUrl);
    }
});

window.onerror = function (msg, url, line) {
    console.error(`ERROR v165: ${msg} at ${line}`);
    return false;
};
