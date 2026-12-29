// Jména osad a krajů. Mapa pak není jen „vlevo nahoře ten les“, ale Vlčí les a Čertovo jezero.
import { S } from '../sim/state.js';
import { N, terrain, FOREST, WATER, ROCK, FORD } from '../sim/map.js';

const RIVERS = ['Bystrá', 'Divoká řeka', 'Stříbrnka', 'Kamenná řeka', 'Lososí řeka', 'Hučivá', 'Olšava', 'Ledná', 'Modrava', 'Vydří řeka', 'Meandr', 'Hlubočice'];
const TOWNS = ['Lhota', 'Březová', 'Kamenice', 'Doubrava', 'Javorník', 'Olšany', 'Hradiště', 'Rokytná', 'Lipnice', 'Bystřice', 'Studénka', 'Skalice', 'Habřina', 'Kopeček', 'Vrbno', 'Dubí', 'Lukov', 'Jedlová', 'Osek', 'Týnec', 'Mlýnice', 'Střítež', 'Bukovany', 'Želeč', 'Háje', 'Podlesí', 'Zábřeh', 'Lomnice', 'Kunov', 'Radotín', 'Ostrov', 'Višňová', 'Hlubočky', 'Světlá', 'Nové Dvory', 'Rudná', 'Lučina', 'Úvaly', 'Brodek', 'Zlatníky', 'Horka', 'Lázně', 'Ovčáry', 'Medlov', 'Jasenná', 'Košíře', 'Sosnová', 'Tisová', 'Vápenná', 'Mokřany'];
const PLACES = {
    [FOREST]: ['Vlčí les', 'Černý hvozd', 'Medvědí les', 'Tichý bor', 'Soví háj', 'Jelení les', 'Starý hvozd', 'Zbojnický les', 'Mechový bor', 'Havraní les', 'Bludný les', 'Liščí háj', 'Královský hvozd', 'Dubový háj', 'Hluboký les', 'Smrčina'],
    [WATER]: ['Rusalčí tůň', 'Žabí tůň', 'Ledová tůň', 'Stříbrná tůň', 'Hluboká tůň', 'Mlžné oko', 'Račí tůň', 'Vodníkova tůň', 'Tichá tůň'],
    [ROCK]: ['Dračí hřbet', 'Orlí štíty', 'Kamenná hradba', 'Kozí hřebeny', 'Větrné skály', 'Krkavčí skály', 'Obří zuby', 'Sněžné vrchy', 'Stará hora', 'Bouřné štíty', 'Vlčí stezky', 'Čertova stěna']
};
const LAKES = ['Čertovo jezero', 'Labutí jezero', 'Stříbrné jezero', 'Černé jezero', 'Hluboké jezero', 'Zrcadlové jezero', 'Vydří jezero', 'Ledové jezero'];
const SEAS = ['Šedé moře', 'Mlžné moře', 'Severní moře', 'Dračí moře'];
export let places = [];

const shuffled = (list, seed) => { const a = [...list]; let s = seed * 9301 + 49297; for (let i = a.length - 1; i > 0; i--) { s = (s * 16807 + 11) % 2147483647; const j = s % (i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// Brod řeku nedělí, takže celá má jedno jméno
const kindOf = (i) => terrain[i] === FORD ? WATER : terrain[i];

/** Projde souvislé lesy, vody a hory a ty větší pojmenuje. */
export function namePlaces() {
    places = [];
    const done = new Uint8Array(N * N), queue = new Int32Array(N * N), lists = Object.fromEntries(Object.entries(PLACES).map(([k, l]) => [k, shuffled(l, S.seed + Number(k))])), least = { [FOREST]: 210, [WATER]: 70, [ROCK]: 90 };
    const found = [];
    for (let start = 0; start < N * N; start++) {
        const kind = kindOf(start);
        if (done[start] || !(kind in PLACES)) continue;
        let tail = 0, sx = 0, sy = 0;
        done[start] = 1; queue[tail++] = start;
        for (let head = 0; head < tail; head++) {
            const i = queue[head], x = i % N;
            sx += x; sy += (i / N) | 0;
            for (const n of [x > 0 ? i - 1 : -1, x < N - 1 ? i + 1 : -1, i - N, i + N]) if (n >= 0 && n < N * N && !done[n] && kindOf(n) === kind) { done[n] = 1; queue[tail++] = n; }
        }
        if (tail < least[kind]) continue;
        // Nápis patří na políčko kraje, které je jeho těžišti nejblíž
        const cx = sx / tail, cy = sy / tail, cells = queue.subarray(0, tail), px = (i) => i % N - cx, py = (i) => ((i / N) | 0) - cy;
        const nearest = (tx, ty) => { let best = cells[0], bestDist = Infinity; for (const i of cells) { const d = Math.hypot(px(i) - tx, py(i) - ty); if (d < bestDist) { bestDist = d; best = i; } } return { x: best % N, y: (best / N) | 0 }; };
        let wide = 0, atEdge = 0, xx = 0, yy = 0, xy = 0;
        for (const i of cells) { const x = px(i), y = py(i); wide = Math.max(wide, Math.hypot(x, y)); xx += x * x; yy += y * y; xy += x * y; if (i % N === 0 || i % N === N - 1 || i < N || i >= N * (N - 1)) atEdge++; }
        const isSea = kind === WATER && atEdge > N / 3, isRiver = kind === WATER && !isSea && wide * wide > tail * 0.7, axis = 0.5 * Math.atan2(2 * xy, xx - yy);
        // Dlouhá řeka a moře mají jméno na dvou místech, ať je vidět i zblízka
        const spots = (isRiver || isSea) && wide > 105 ? [-0.5, 0.5].map(k => nearest(Math.cos(axis) * wide * k, Math.sin(axis) * wide * k)) : [nearest(0, 0)];
        found.push({ kind, size: isRiver ? Math.min(tail, 700) : tail, spots, isRiver, isSea });
    }
    found.sort((a, b) => b.size - a.size);
    const rivers = shuffled(RIVERS, S.seed), lakes = shuffled(LAKES, S.seed), seas = shuffled(SEAS, S.seed);
    for (const f of found) {
        const name = (f.isSea ? seas : f.isRiver ? rivers : f.kind === WATER && f.size > 700 ? lakes : lists[f.kind]).pop();
        if (name) for (const spot of f.spots) places.push({ ...f, ...spot, name });
    }
}

const given = new Map();
export function forgetTownNames() { given.clear(); }
export function townName(town) {
    if (town.isCastle) return 'Hrad';
    if (!given.has(town.id)) {
        const list = shuffled(TOWNS, S.seed), used = given.size;
        given.set(town.id, used < list.length ? list[used] : `Nová ${list[used % list.length]}`);
    }
    return given.get(town.id);
}
