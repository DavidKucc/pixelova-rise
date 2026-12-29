// Úvodní obrazovka, nápověda a konec hry.
import { S, soldiersOf } from '../sim/state.js';
import * as C from '../sim/config.js';
import { svg } from '../view/icons.js';
import { regionOf } from '../sim/generate.js';
import { percent, clock } from './hud.js';

const $ = (id) => document.getElementById(id), chosen = { foes: 1, level: 1, isEndless: false };
/** Jak dobře počítač hraje: slow = kolikrát pomaleji se rozhoduje, smart = používá slabá místa, obory a protitahy, fronts = kolik útoků vede najednou. */
export const LEVELS = [['Klidný', { slow: 3, fight: 0.7, smart: 0, wait: 240, wealth: 0.9 }], ['Běžný', { slow: 3, smart: 1, wait: 120, fronts: 1 }], ['Tvrdý', { slow: 1, smart: 1 }]];

const WAYS = [
    ['map', 'Objevuj', 'Mapa je pokaždé jiná. Zvěd ji odkrývá a osadu založíš jen tam, kde už jsi byl.'],
    ['town', 'Osiduj', 'Louka dá lidi, les dřevo, ložisko železo. Větší osada dostane obor, třeba tržiště.'],
    ['spring', 'Drž vzácná místa', 'Pastviny zlevní jezdce, lom obory osad, pramen zrychlí doplňování.'],
    ['cut', 'Odřízni', 'Co ztratí spojení s hradem, to za půl minuty zpustne. Hledej slabá místa.'],
    ['snow', 'Využij zimu', 'Řeky zamrznou a otevřou cestu. A všichni se dozví, kde se po tání objeví poklad.'],
    ['castle', 'Dobuď hrad', 'Každý rok má míň obránců. Kdo ho dobude, převezme celou říši.']
];

export function buildMenu(onStart) {
    $('ways').innerHTML = WAYS.map(([icon, title, text]) => `<div>${svg(icon)}<b>${title}</b>${text}</div>`).join('');
    const group = (id, key, list) => { for (const [value, name] of list) { const b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.classList.toggle('on', chosen[key] === value); b.onclick = () => { chosen[key] = value; $(id).querySelectorAll('button').forEach(o => o.classList.toggle('on', o === b)); }; $(id).append(b); } };
    group('pick-foes', 'foes', [[1, 'Jeden'], [3, 'Tři']]);
    group('pick-level', 'level', LEVELS.map(([name], k) => [k, name]));
    group('pick-length', 'isEndless', [[false, 'Čtyři roky'], [true, 'Do posledního hradu']]);
    $('go').onclick = () => onStart({ foes: chosen.foes, isEndless: chosen.isEndless, ai: LEVELS[chosen.level][1], seed: Math.floor(Number($('pick-seed').value)) || newSeed() });
}
/** Nová mapa pro další hru, nikdy ne stejný druh kraje dvakrát po sobě. */
export function newSeed(last = S.region) { for (;;) { const seed = 1 + Math.floor(Math.random() * 99999); if (regionOf(seed) !== last) return seed; } }
export const showMenu = (isOn) => { $('start').hidden = !isOn; };

$('help-box').innerHTML = `<h2>Jak se hraje</h2>
<h3>Země</h3><p>Osadu založíš klávesou <kbd>B</kbd> nebo z nabídky u hradu, kdekoliv v objeveném kraji. Kraj kolem ní se pomalu zabarví tvou barvou. Surovinu dává sama půda: louka lidi, les dřevo, rezavá země železo. Trochu lidí a dřeva chodí pořád i od hradu.</p>
<h3>Obory osad</h3><p>Když tábor vyroste na vesnici, může dostat jeden obor. ${Object.entries(C.CRAFTS).map(([, v]) => `<b>${v.name}</b>: ${v.gift.charAt(0).toLowerCase()}${v.gift.slice(1, -1)}`).join('. ')}. Nic z toho není povinné.</p>
<h3>Vzácná místa</h3><p>Patří tomu, na čí zemi leží. ${Object.values(C.PLACES).map(v => `<b>${v.name}</b>: ${v.gift.charAt(0).toLowerCase()}${v.gift.slice(1, -1)}`).join('. ')}.</p>
<h3>Poklad</h3><p>Každou zimu, po které se hraje dál, se všichni dozví, kde se po tání objeví poklad. Bere ho ten, kdo u něj s oddílem vydrží ${C.TREASURE_TIME} sekund bez nepřítele. Klávesa <kbd>P</kbd> na místo skočí.</p>
<h3>Spojení</h3><p>Všechno musí být po tvé zemi spojené s hradem. Oddíl, který stojí na cizí zemi, spojení pod sebou přetrhne. Odříznutá osada má zásoby na ${C.SUPPLIES} sekund, pak zpustne a připadne tomu, kdo k ní první dojde. Právě dobytá osada má ${C.MILITIA_TAKEN} obránců a zásoby na ${C.SUPPLIES_TAKEN} sekund, ať ji stihneš připojit. Nůžky u soupeřovy osady říkají, o kolik mapy přijde, když o ni přijde.</p>
<h3>Boj</h3><p>Kopí platí na jízdu, jízda na lučištníky, lučištníci na kopí. Rána do boku bolí dvakrát. Kdo pět vteřin stojí, kryje se. V létě se v lese schováš a přepadneš toho, kdo jde kolem.</p><p>U osad má každý svou práci: kopiníci nejrychleji dobývají a do vlastní osady se schovají jako posádka, lučištníci zdálky ubírají obránce, jezdci drancují suroviny.</p>
<h3>Zima</h3><p>Trvá ${C.WINTER} sekund. Řeky a jezera se dají přejít, les neschová a mimo vlastní zemi vojáci mrznou. Než led roztaje, oddíly z něj samy sejdou.</p>
<h3>Hrady</h3><p>V prvním roce má hrad ${C.castleMilitia(1)} obránců, v druhém ${C.castleMilitia(2)}, ve třetím ${C.castleMilitia(3)} a ve čtvrtém ${C.castleMilitia(4)}. V zápase bez limitu jich od pátého roku zbývá jen ${C.castleMilitia(5)}. Kdo hrad dobude, převezme celou říši: zem i osady s obory. Hrad jde i vyhladovět. Když kolem něj stojí víc než ${C.RING_MEN} cizích vojáků a je jich aspoň o polovinu víc než domácích, každou vteřinu mu ubude obránce a dává jen třetinu surovin.</p>
<h3>Výhra</h3><p>Zápas na čtyři roky vyhraje, kdo zůstane poslední, kdo drží ${Math.round(C.WIN_SHARE[2] * 100)} % země ${C.WIN_HOLD} sekund (když zbývají tři hráči, stačí ${Math.round(C.WIN_SHARE[3] * 100)} %, a když čtyři, ${Math.round(C.WIN_SHARE[4] * 100)} %), nebo kdo má po čtvrté zimě nejvíc země. Zápas do posledního hradu nemá limit a země v něm sama nevyhrává.</p>
<h3>Ovládání</h3><dl><dt><kbd>pravé</kbd> na vlastní hrad nebo osadu</dt><dd>nabídka: verbování, obor, nová osada, posádka. Otevře se, když nemáš vybrané vojáky</dd><dt><kbd>levé</kbd></dt><dd>vybrat, tažením víc oddílů, dvojklikem všechny stejné</dd><dt><kbd>pravé</kbd></dt><dd>jít, útočit, dobývat; tažením se oddíly postaví do řady</dd><dt><kbd>Shift</kbd> + <kbd>pravé</kbd></dt><dd>další rozkaz v řadě: dobij tuhle osadu, pak tamtu, pak se vrať</dd><dt><kbd>mezerník</kbd></dt><dd>pauza, rozkazy jdou dávat i v ní</dd><dt><kbd>Q</kbd> <kbd>W</kbd> <kbd>E</kbd> <kbd>R</kbd></dt><dd>kopiníci, lučištníci, jezdci, zvěd</dd><dt><kbd>T</kbd> <kbd>U</kbd> <kbd>I</kbd> <kbd>O</kbd></dt><dd>vybraná osada bude pevnost, tržiště, sýpka, cvičiště</dd><dt><kbd>Y</kbd></dt><dd>u vybrané osady se budou objevovat noví vojáci</dd><dt><kbd>pravé</kbd> s kopiníky na vlastní osadu</dt><dd>schovají se v ní jako posádka</dd><dt><kbd>S</kbd> <kbd>H</kbd> <kbd>X</kbd></dt><dd>stát, držet místo, zvěd zase objevuje sám</dd><dt><kbd>A</kbd> <kbd>Tab</kbd></dt><dd>celé vojsko, další oddíl bez práce</dd><dt><kbd>Ctrl</kbd> + <kbd>1</kbd>–<kbd>9</kbd></dt><dd>uložit skupinu, číslem ji vyvoláš</dd><dt><kbd>G</kbd> <kbd>P</kbd> <kbd>Backspace</kbd></dt><dd>skok k hradu, k pokladu, k poslednímu hlášení</dd><dt>kolečko, šipky</dt><dd>přiblížení, posun (i prostředním tlačítkem nebo okrajem obrazovky)</dd></dl>
<button class="main" id="help-close">Zpátky do hry</button>`;
export function toggleHelp(isOn = $('help').hidden) { $('help').hidden = !isOn; return isOn; }
$('help-close').onclick = () => $('help').dispatchEvent(new Event('close'));

export function showEnd(me, { onNew, onSame, onMenu }) {
    // Komu padne hrad, ten končí hned, i když ostatní hrají dál
    const { winner, reason, shares } = S.over || { winner: S.players[me].beatenBy, reason: 'castle', shares: S.players.map(p => p.share) }, won = winner === me, w = S.players[winner];
    const why = { castle: won ? (S.players.length > 2 ? 'Zbyl jediný hrad, a to tvůj.' : 'Dobyl jsi soupeřův hrad.') : S.players[me].out ? `${w.name} dobyli tvůj hrad a převzali celou tvou říši.` : `${w.name} dobyli poslední cizí hrad.`, land: `${won ? 'Udržel jsi' : w.name + ' udrželi'} potřebný kus mapy.`, time: `Čtyři roky uplynuly a ${won ? 'máš' : w.name + ' mají'} nejvíc země.` }[reason];
    $('over-box').innerHTML = `<h2>${won ? 'Vyhrál jsi!' : 'Prohrál jsi'}</h2><p>${why} Hrálo se ${clock(S.time)} v kraji ${S.region}, mapa číslo ${S.seed}.</p>
        <table><tr><th></th><th>Země</th><th>Založil</th><th>Dobyl</th><th>Hrady</th><th>Přidaly se</th><th>Zpustly mu</th><th>Poklady</th><th>Ztratil oddílů</th><th>Vojáků teď</th></tr>${S.players.map(p => `<tr><td style="color:color-mix(in srgb, ${p.color} 60%, white)">${p.id === me ? 'Ty' : p.name}</td><td>${percent(shares[p.id])}</td>${[p.founded, p.conquered, p.castles, p.joined, p.starved, p.treasures, p.lost].map(v => `<td>${v || 0}</td>`).join('')}<td>${Math.round(soldiersOf(p.id))}</td></tr>`).join('')}</table>
        <div class="choices"><button class="main" id="again">Nová mapa</button><button class="side" id="same">Tahle mapa znovu</button><button class="side" id="menu">Nabídka</button></div>`;
    $('over').hidden = false;
    for (const [id, act] of [['again', onNew], ['same', onSame], ['menu', onMenu]]) $(id).onclick = () => { $('over').hidden = true; act(); };
}
