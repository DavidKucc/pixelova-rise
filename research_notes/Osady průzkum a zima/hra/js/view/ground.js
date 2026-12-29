// Krajina: na začátku zápasu se jednou namaluje do dvou velkých obrázků (léto a zima) a pak ji každý
// snímek skládá shader. Ten přidá barvu území, hranice, vlnky, sníh a pergamen tam, kde ještě nikdo nebyl.
// Prohlížeči může grafika kdykoli spadnout, třeba když dojde paměť. Hra si pak vezme nové plátno a maluje znovu.
import { S } from '../sim/state.js';
import { N, terrain, land, linked, ROCK, WATER, FORD, ORE, FOREST } from '../sim/map.js';
import { explored, seen, V } from '../sim/vision.js';
import { dressMap } from './scenery.js';

export const BAKE = Math.min(10, Number(new URLSearchParams(location.search).get('detail')) || 10); // pixelů na políčko

const VERTEX = `#version 300 es
void main() { gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2. - 1., 0., 1.); }`;

const COMMON = `#version 300 es
precision highp float; precision highp sampler2D;
const float N = ${N}.;
out vec4 color;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 17.; a *= .5; } return s; }
float lum(vec3 c) { return dot(c, vec3(.3, .59, .11)); }
vec4 soft(sampler2D t, vec2 p) { // z hranaté mřížky plynulý obrys
  vec2 st = p - .5, i = floor(st), f = st - i, f2 = f * f, f3 = f2 * f;
  vec2 w0 = (1. - f) * (1. - f) * (1. - f) / 6., w1 = (4. - 6. * f2 + 3. * f3) / 6., w3 = f3 / 6., w2 = 1. - w0 - w1 - w3;
  vec2 g0 = w0 + w1, g1 = w2 + w3, a = (i + w1 / g0 - .5) / N, b = (i + w3 / g1 + 1.5) / N;
  return g0.y * (g0.x * texture(t, a) + g1.x * texture(t, vec2(b.x, a.y))) + g1.y * (g0.x * texture(t, vec2(a.x, b.y)) + g1.x * texture(t, b)); }
`;

const PAINT = COMMON + `
uniform float uCell, uHeight, uWinter; uniform vec2 uFrom;
uniform sampler2D tShape, tShape2;
void main() {
  vec2 p = uFrom + vec2(gl_FragCoord.x, uHeight - gl_FragCoord.y) / uCell;
  vec4 s = soft(tShape, p) * 16. - 8.; float ford = soft(tShape2, p).r * 16. - 8.;
  float big = fbm(p * .035), mid = fbm(p * .15 + 9.), fine = fbm(p * .9 + 3.), grain = noise(p * 4.1), wob = fbm(p * .5 + 20.) - .47;
  float blades = noise(vec2(p.x * 5. + mid * 4., p.y * 1.7));
  vec3 g = mix(vec3(.455, .588, .306), vec3(.655, .698, .384), smoothstep(.28, .70, big));
  g = mix(g, vec3(.376, .529, .290), smoothstep(.45, .72, mid) * .55);
  g = mix(g, vec3(.741, .714, .427), smoothstep(.60, .78, fbm(p * .07 + 40.)) * .5);
  g *= (.90 + .17 * fine) * (.96 + .08 * blades);
  float forest = smoothstep(-1.8, .8, s.a + wob * 1.8), foot = smoothstep(-3.6, .3, s.r + wob * 2.4), ore = smoothstep(-1.4, .7, s.b + wob * 2.), sand = smoothstep(-1.9, -.4, s.g + wob * 1.6);
  g = mix(g, vec3(.302, .420, .243) * (.85 + .3 * fine), forest * .92);
  g = mix(g, vec3(.561, .522, .431) * (.80 + .36 * fine), foot * .88);
  g = mix(g, mix(vec3(.486, .333, .247), vec3(.667, .451, .298), smoothstep(.3, .7, fine)), ore * .92);
  g = mix(g, vec3(.855, .784, .588) * (.90 + .16 * fine), sand);
  g = mix(g, vec3(.459, .435, .404) * (.75 + .5 * fine), smoothstep(-.3, .5, s.r + wob));
  float depth = s.g + wob * .8, water = smoothstep(-.12, .12, depth), shallow = smoothstep(-1., 1.2, ford + wob);
  vec3 w = mix(vec3(.537, .761, .722), vec3(.204, .478, .588), smoothstep(.1, 3.4, depth + fine * .8));
  w = mix(w, vec3(.647, .765, .667) * (.9 + .2 * fine), shallow * .75);
  if (uWinter > .5) {
    float cover = smoothstep(.12, .40, mid * .55 + fine * .45);
    vec3 snow = mix(vec3(.780, .847, .914), vec3(.957, .972, .984), smoothstep(.30, .62, fine * .6 + big * .4)) * (.97 + .04 * grain);
    g = mix(mix(g, vec3(.70, .69, .64), .5), snow, cover * (1. - .25 * foot) * (1. - .35 * ore));
    float crack = abs(noise(p * .55 + 3.) - .5), crack2 = abs(noise(p * 1.3 + 31.) - .5);
    w = mix(vec3(.667, .820, .890), vec3(.839, .922, .953), smoothstep(.3, .65, fbm(p * .3)));
    w = mix(w, vec3(.965, .985, 1.), smoothstep(.016, .004, crack) * .8 + smoothstep(.010, .002, crack2) * .5);
    w = mix(w, snow, smoothstep(.52, .70, fbm(p * .22 + 60.)) * .8);
  }
  g *= 1. - .22 * smoothstep(-1.2, -.05, depth) * (1. - water);
  color = vec4(mix(g, w, water), 1);
}`;

const FRAME = COMMON + `
uniform vec2 uRes, uCam; uniform float uCell, uTime, uSnow, uAutumn, uNight, uShow;
uniform vec3 uCol[4]; uniform vec3 uGhost;
uniform sampler2D tSummer, tWinter, tShape, tLand, tMask;
float line(float v, float at, float width) { float w = max(fwidth(v), 1e-4); return clamp((width - abs(v - at)) / w + .5, 0., 1.); }
float over(float v, float at) { return clamp((v - at) / max(fwidth(v), 1e-4) + .5, 0., 1.); }
void main() {
  vec2 p = uCam + vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uCell;
  float off = max(max(-p.x, -p.y), max(p.x - N, p.y - N));
  if (off > 0.) { // stůl, na kterém mapa leží
    float planks = fract(p.y / 26.), wood = fbm(vec2(p.x * .05, p.y * 1.1)) * .55 + fbm(vec2(p.x * .4, p.y * 6.)) * .25;
    vec3 t = mix(vec3(.165, .110, .078), vec3(.290, .196, .133), wood) * (planks < .015 ? .55 : 1.);
    color = vec4(t * (1. - .55 * smoothstep(5., 0., off)), 1); return;
  }
  vec2 uv = p / N;
  vec2 wave = (vec2(noise(p * .33), noise(p * .33 + 50.)) - .5) * 1.5;
  vec4 land = clamp(soft(tLand, p + wave), 0., 1.), mask = clamp(soft(tMask, p), 0., 1.); vec4 shape = soft(tShape, p) * 16. - 8.;
  vec3 a = texture(tSummer, uv).rgb, b = texture(tWinter, uv).rgb;
  float drift = clamp((fbm(p * .20 + 5.) - .22) * 1.5 + (noise(p * 1.3) - .5) * .12, 0., .8), snow = smoothstep(drift * .8, drift * .8 + .2, uSnow);
  // podzim: listí zežloutne dřív, než přijde zima
  float leaf = smoothstep(-1.2, .5, shape.a) * smoothstep(.0, .10, a.g - a.b) * smoothstep(-.02, .06, a.g - a.r + .04);
  a = mix(a, vec3(a.g * 1.45, a.g * (.70 + .40 * noise(p * .6)), a.b * .55), uAutumn * leaf * .85);
  a = mix(a, a * vec3(1.10, 1.0, .82), uAutumn * .5);
  vec3 c = mix(a, b, snow);
  // vlnky a odlesky na vodě
  float water = over(shape.g, .12);
  if (water > 0. && snow < .99) {
    float rip = noise(vec2(p.x * .9 + uTime * .22, p.y * 2.6 - uTime * .10)) * noise(vec2(p.x * 1.7 - uTime * .17, p.y * 3.9));
    c += water * (1. - snow) * (.34 * smoothstep(.40, .62, rip) - .035);
    float foam = line(shape.g + .16 * sin(uTime * 1.1 + noise(p * .5) * 9.), .42, .09);
    c = mix(c, vec3(.92, .97, .95), foam * .55 * (1. - snow));
  }
  // stíny mraků
  float cloud = smoothstep(.50, .74, fbm(p * .018 + vec2(uTime * .006, uTime * .0025)));
  c *= 1. - .15 * cloud * (1. - uSnow * .5);

  // území: uvnitř jemný nádech, ke kraji sytější a pevná hranice
  float cut = mask.b, stripes = smoothstep(.40, .60, abs(fract((p.x + p.y) * .22 + uTime * .05) - .5) * 2.);
  for (int i = 0; i < 4; i++) {
    float v = i == 0 ? land.r : i == 1 ? land.g : i == 2 ? land.b : land.a; if (v < .01) continue;
    vec4 wide4 = textureLod(tLand, uv, 2.6); float wide = i == 0 ? wide4.r : i == 1 ? wide4.g : i == 2 ? wide4.b : wide4.a;
    vec3 side = uCol[i]; float in1 = over(v, .5), rim = 1. - smoothstep(.42, .98, wide), amount = (.20 + .40 * rim) * (1. - .30 * water);
    vec3 tinted = side * (.34 + 1.12 * lum(c));
    vec3 t = mix(c, tinted, amount);
    t = mix(t, mix(vec3(lum(c)) * .92, side, .18 + .30 * stripes), cut * .75);
    c = mix(c, t, in1);
    c = mix(c, side * .32, line(v, .465, .055) * .6 * smoothstep(1.2, 4., uCell));
    c = mix(c, mix(side, vec3(1), .10), line(v, .57, uCell > 7. ? .062 : .12));
  }
  // co by přibylo novou osadou
  if (mask.a > .01) {
    float inside = over(mask.a, .5), hatch = smoothstep(.30, .60, abs(fract((p.x - p.y) * .30 - uTime * .35) - .5) * 2.);
    c = mix(c, mix(c, uGhost * (.45 + .9 * lum(c)), .42 + .24 * hatch), inside);
    c = mix(c, vec3(1., .97, .82), line(mask.a, .52, .10));
  }
  // co zrovna nikdo nehlídá, je vybledlé
  float known = max(mask.r, uShow), live = max(mask.g, uShow);
  vec3 faded = mix(vec3(lum(c)), c, .62) * vec3(.90, .87, .80);
  c = mix(faded, c, smoothstep(.25, .75, live));
  // neobjevená země je prázdný pergamen, okraj se vpíjí jako barva
  float ragged = known + (fbm(p * .42) - .47) * .55 + (fbm(p * 1.9 + 5.) - .47) * .16, open = smoothstep(.44, .54, ragged);
  if (open < 1.) {
    float stain = fbm(p * .045 + 70.), fibre = noise(vec2(p.x * 3.1, p.y * .7)) * .5 + noise(vec2(p.x * .8, p.y * 4.3)) * .5;
    vec3 paper = mix(vec3(.757, .655, .459), vec3(.867, .784, .600), smoothstep(.25, .7, stain)) * (.955 + .07 * fibre);
    paper *= 1. - .07 * smoothstep(.55, .85, fbm(p * .07 + 12.));
    vec2 grid = abs(fract(p / 24. - .5) - .5) * 24.; paper *= 1. - .10 * smoothstep(.16, .05, min(grid.x, grid.y));
    float frame = min(min(p.x, p.y), min(N - p.x, N - p.y)); paper *= mix(.72, 1., smoothstep(0., 9., frame + stain * 4.));
    float ink = smoothstep(.12, .0, abs(ragged - .40)) * .55; paper = mix(paper, vec3(.32, .22, .13), ink * (1. - open));
    c = mix(paper, c, open);
  }
  float frame = min(min(p.x, p.y), min(N - p.x, N - p.y));
  c = mix(vec3(.25, .17, .10), c, smoothstep(.10, .45, frame));
  c = mix(c, c * vec3(.80, .88, 1.08), uSnow * .22);
  if (uCell > 11.) c *= .975 + .05 * noise(p * uCell * .45);
  color = vec4(c, 1);
}`;

/** Vzdálenost od kraje tvaru: uvnitř kladná, venku záporná, nejvýš 8 políček. */
function signedDistance(isIn) {
    const measure = (inside) => {
        const d = new Float32Array(N * N), relax = (i, j, cost) => { if (d[j] + cost < d[i]) d[i] = d[j] + cost; };
        for (let i = 0; i < N * N; i++) d[i] = isIn(i) === inside ? 99 : 0;
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x; if (x) relax(i, i - 1, 1); if (y) relax(i, i - N, 1); if (x && y) relax(i, i - N - 1, 1.41); if (y && x < N - 1) relax(i, i - N + 1, 1.41); }
        for (let y = N - 1; y >= 0; y--) for (let x = N - 1; x >= 0; x--) { const i = y * N + x; if (x < N - 1) relax(i, i + 1, 1); if (y < N - 1) relax(i, i + N, 1); if (x < N - 1 && y < N - 1) relax(i, i + N + 1, 1.41); if (y < N - 1 && x) relax(i, i + N - 1, 1.41); }
        return d;
    };
    const into = measure(true), out = measure(false);
    return into.map((d, i) => d > 0 ? d - 0.5 : 0.5 - out[i]);
}

function shapes() {
    const pack = (list) => {
        const data = new Uint8Array(N * N * 4), fields = list.map(kinds => signedDistance(i => kinds.includes(terrain[i])));
        fields.forEach((f, k) => f.forEach((d, i) => { data[4 * i + k] = Math.max(0, Math.min(255, Math.round((d + 8) / 16 * 255))); }));
        return data;
    };
    return [pack([[ROCK], [WATER, FORD], [ORE], [FOREST]]), pack([[FORD]])];
}

function program(gl, fragment) {
    const made = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source); gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
        gl.attachShader(made, shader);
    }
    gl.linkProgram(made); gl.useProgram(made);
    gl.bindVertexArray(gl.createVertexArray());
    return (name) => gl.getUniformLocation(made, name);
}

function texture(gl, unit, filter, mips = false) {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
}
const fill = (gl, unit, size, data) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, data); };

let gl = null, isOpen = false, isPainted = false, shown = null, mask = null, small = {};
const where = {}, PART = N / 4; // strana jednoho malovaného dílu v políčkách

/** Připraví plátno, na které se krajina skládá. Vrátí false, když prohlížeč grafiku zrovna nedá. */
function openCanvas() {
    let canvas = document.getElementById('ground');
    if (gl) { const fresh = canvas.cloneNode(); canvas.replaceWith(fresh); canvas = fresh; } // na plátno, kterému grafika spadla, už kreslit nejde
    gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) return false;
    const at = program(gl, FRAME), size = N * BAKE;
    ['uRes', 'uCam', 'uCell', 'uTime', 'uSnow', 'uAutumn', 'uShow', 'uCol', 'uGhost'].forEach(name => { where[name] = at(name); });
    ['tSummer', 'tWinter', 'tShape', 'tLand', 'tMask'].forEach((name, unit) => {
        texture(gl, unit, gl.LINEAR, unit < 2 || unit === 3); gl.uniform1i(at(name), unit);
        if (unit < 2) gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(size)) + 1, gl.RGBA8, size, size);
    });
    return isOpen = true;
}

/** Namaluje léto i zimu se stromy a horami. Maluje po dílech, aby se při každém zápase nehromadila v paměti plátna velká jako celá mapa. */
function paintMap(shape) {
    const [brush, sheet] = [0, 0].map(() => Object.assign(document.createElement('canvas'), { width: PART * BAKE, height: PART * BAKE }));
    const paint = brush.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true }), ctx = sheet.getContext('2d', { alpha: false });
    if (!paint) return false;
    const at = program(paint, PAINT);
    shape.forEach((data, unit) => { texture(paint, unit, paint.LINEAR); fill(paint, unit, N, data); });
    paint.uniform1i(at('tShape'), 0); paint.uniform1i(at('tShape2'), 1); paint.uniform1f(at('uCell'), BAKE); paint.uniform1f(at('uHeight'), brush.height);
    paint.viewport(0, 0, brush.width, brush.height);
    [false, true].forEach((isWinter, unit) => {
        const dress = dressMap(BAKE, isWinter), little = small[isWinter ? 'winter' : 'summer'] = Object.assign(document.createElement('canvas'), { width: N, height: N }), mini = little.getContext('2d');
        mini.imageSmoothingQuality = 'high';
        paint.uniform1f(at('uWinter'), isWinter ? 1 : 0); gl.activeTexture(gl.TEXTURE0 + unit);
        for (let y = 0; y < N; y += PART) for (let x = 0; x < N; x += PART) {
            paint.uniform2f(at('uFrom'), x, y); paint.drawArrays(paint.TRIANGLES, 0, 3);
            ctx.drawImage(brush, 0, 0); dress(ctx, x, y, PART);
            gl.texSubImage2D(gl.TEXTURE_2D, 0, x * BAKE, y * BAKE, gl.RGBA, gl.UNSIGNED_BYTE, sheet);
            mini.drawImage(sheet, x, y, PART, PART);
        }
        gl.generateMipmap(gl.TEXTURE_2D);
    });
    paint.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
}

/** Je co kreslit? Když ne, je potřeba zavolat prepareGround znovu. */
export const isGroundReady = () => isPainted && !gl.isContextLost();

/** Namaluje krajinu: po začátku zápasu, až je hotová mapa, a potom vždycky, když prohlížeči spadne grafika. Vrátí, jestli se to povedlo. */
export function prepareGround() {
    isPainted = false;
    try {
        if ((!isOpen || gl.isContextLost()) && !openCanvas()) return false;
        const shape = shapes();
        if (!paintMap(shape)) return false;
        fill(gl, 2, N, shape[0]);
        shown = new Float32Array(N * N * 4); mask = new Float32Array(N * N * 4); landBytes.fill(0); maskBytes.fill(0); settled.fill(255);
        easeLand(1, null, 0);
        isPainted = true;
    } catch (error) { isOpen = false; console.warn('Krajina se nenamalovala, zkusím to znovu.', error); } // nejspíš spadla uprostřed malování
    return isGroundReady();
}
export const smallMap = (isWinter) => small[isWinter ? 'winter' : 'summer'];

// Rozmaže schody: průměr okolí 5×5, počítaný nejdřív po řádcích a pak po sloupcích. Počítají se jen dlaždice, kde se
// něco změnilo; bylo by zbytečné projít pokaždé celou mapu. gap = rozestup vzorků, first a last = které barvy.
const TILE = 16, TILES = Math.ceil(N / TILE), half = new Float32Array(N * N * 4), W0 = 0.11, W1 = 0.24, W2 = 0.30;
function smooth(source, target, tiles, first, last, gap) {
    for (let t = 0; t < TILES * TILES; t++) {
        if (!tiles[t]) continue;
        const x0 = t % TILES * TILE, y0 = Math.floor(t / TILES) * TILE, x1 = Math.min(N, x0 + TILE), y1 = Math.min(N, y0 + TILE), edge = 2 * gap;
        for (let y = Math.max(0, y0 - edge); y < Math.min(N, y1 + edge); y++) for (let x = x0; x < x1; x++) {
            const i = 4 * (y * N + x), a = Math.max(-x, -edge) * 4, b = Math.max(-x, -gap) * 4, d = Math.min(N - 1 - x, gap) * 4, e = Math.min(N - 1 - x, edge) * 4;
            for (let j = i + first; j <= i + last; j++) half[j] = (source[j + a] + source[j + e]) * W0 + (source[j + b] + source[j + d]) * W1 + source[j] * W2;
        }
        for (let y = y0; y < y1; y++) {
            const row = 4 * N, a = Math.max(-y, -edge) * row, b = Math.max(-y, -gap) * row, d = Math.min(N - 1 - y, gap) * row, e = Math.min(N - 1 - y, edge) * row;
            for (let x = x0; x < x1; x++) for (let i = 4 * (y * N + x), j = i + first; j <= i + last; j++) target[j] = (half[j + a] + half[j + e]) * W0 + (half[j + b] + half[j + d]) * W1 + half[j] * W2;
        }
    }
}

const landBytes = new Uint8Array(N * N * 4), maskBytes = new Uint8Array(N * N * 4), settled = new Uint8Array(N * N);
const landTiles = new Uint8Array(TILES * TILES), seenTiles = new Uint8Array(TILES * TILES), shapeTiles = new Uint8Array(TILES * TILES);
function touch(tiles, x, y, by) {
    const x0 = Math.max(0, x - by) >> 4, x1 = Math.min(N - 1, x + by) >> 4, y0 = Math.max(0, y - by) >> 4, y1 = Math.min(N - 1, y + by) >> 4;
    tiles[y0 * TILES + x0] = tiles[y0 * TILES + x1] = tiles[y1 * TILES + x0] = tiles[y1 * TILES + x1] = 1;
}
/** Plynulý přechod mezi kroky hry: hranice neskáče po políčkách, ale leze. ghost = uzly, které by přidala nová osada. */
function easeLand(k, ghost, viewer) {
    const bit = 1 << viewer, fast = Math.min(1, k * 3), ease = (had, want, by) => Math.abs(want - had) < 2 ? want : had + (want - had) * by;
    landTiles.fill(0); seenTiles.fill(0); shapeTiles.fill(0);
    let hasMoved = false, hasSeen = false, hasShape = false;
    for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
        const o = land[i], n = (y >> 1) * V + (x >> 1), known = explored[n] & bit ? 1 : 0, live = seen[n] & bit ? 1 : 0, cut = o > 0 && !linked[i] ? 1 : 0, plan = ghost && ghost[n] ? 1 : 0;
        const goal = o | known << 3 | live << 4 | cut << 5 | plan << 6;
        if (settled[i] === goal) continue; // už vypadá, jak má
        const j = 4 * i; let isDone = true;
        for (let c = 0; c < 4; c++) {
            const want = o === c + 1 ? 255 : 0, had = shown[j + c];
            if (had !== want) { shown[j + c] = ease(had, want, k); hasMoved = true; touch(landTiles, x, y, 2); if (shown[j + c] !== want) isDone = false; }
        }
        for (let c = 0; c < 4; c++) {
            const want = (goal >> 3 + c & 1) * 255, had = mask[j + c];
            if (had !== want) { mask[j + c] = ease(had, want, c === 3 ? fast : k); if (c < 2) { hasSeen = true; touch(seenTiles, x, y, 4); } else { hasShape = true; touch(shapeTiles, x, y, 2); } if (mask[j + c] !== want) isDone = false; }
        }
        settled[i] = isDone ? goal : 255;
    }
    if (hasMoved) { smooth(shown, landBytes, landTiles, 0, 3, 1); fill(gl, 3, N, landBytes); gl.generateMipmap(gl.TEXTURE_2D); }
    if (hasSeen) smooth(mask, maskBytes, seenTiles, 0, 1, 2);
    if (hasShape) smooth(mask, maskBytes, shapeTiles, 2, 3, 1);
    if (hasSeen || hasShape) fill(gl, 4, N, maskBytes);
}

const rgb = (hex) => [1, 3, 5].map(k => parseInt(hex.slice(k, k + 2), 16) / 255);
let lastEase = 0;

/** Nakreslí krajinu: view = { x, y, cell, width, height } levý horní roh v políčkách, kolik pixelů má políčko a jak velká je obrazovka. */
export function drawGround(view, now, { viewer = 0, ghost = null, ghostOk = true, snow = 0, autumn = 0, showAll = false } = {}) {
    if (now - lastEase > 33) { easeLand(Math.min(1, (now - lastEase) / 260), ghost, viewer); lastEase = now; }
    const { width, height } = view, canvas = gl.canvas;
    if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
    gl.viewport(0, 0, width, height);
    gl.uniform2f(where.uRes, width, height); gl.uniform2f(where.uCam, view.x, view.y);
    gl.uniform1f(where.uCell, view.cell); gl.uniform1f(where.uTime, now / 1000 % 10000);
    gl.uniform1f(where.uSnow, snow); gl.uniform1f(where.uAutumn, autumn); gl.uniform1f(where.uShow, showAll ? 1 : 0);
    const colors = [0, 1, 2, 3].map(k => S.players[k]?.color || '#888888');
    gl.uniform3fv(where.uCol, colors.flatMap(rgb)); gl.uniform3fv(where.uGhost, ghostOk ? [1, .92, .55] : [1, .35, .28]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
}
