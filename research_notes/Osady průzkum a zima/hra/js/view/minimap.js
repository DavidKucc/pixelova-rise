// Mapka v rohu: krajina, území, osady, oddíly a rámeček toho, co je na obrazovce.
import { S, isSoldier } from '../sim/state.js';
import { N, land } from '../sim/map.js';
import { explored, seen, V, canSee, isExplored } from '../sim/vision.js';
import { view } from './camera.js';
import { smallMap } from './ground.js';
import { knownTowns } from './world.js';

const SIZE = 240, layer = document.createElement('canvas');
layer.width = layer.height = N;
const layerCtx = layer.getContext('2d'), pixels = layerCtx.createImageData(N, N);
let last = 0;
const rgb = (hex) => [1, 3, 5].map(k => parseInt(hex.slice(k, k + 2), 16));

export function drawMinimap(canvas, now, viewer, showAll, pings) {
    if (now - last < 160) return;
    last = now;
    const ctx = canvas.getContext('2d'), k = SIZE / N, d = pixels.data, colors = S.players.map(p => rgb(p.color)), bit = 1 << viewer;
    if (canvas.width !== SIZE) canvas.width = canvas.height = SIZE;
    for (let i = 0; i < N * N; i++) {
        const j = 4 * i, n = ((i / N) >> 1) * V + ((i % N) >> 1), o = land[i];
        if (!showAll && !(explored[n] & bit)) { d[j] = 205; d[j + 1] = 180; d[j + 2] = 132; d[j + 3] = 255; continue; }
        if (o > 0) {
            const edge = land[i + 1] !== o || land[i - 1] !== o || land[i + N] !== o || land[i - N] !== o, c = colors[o - 1];
            d[j] = c[0]; d[j + 1] = c[1]; d[j + 2] = c[2]; d[j + 3] = edge ? 255 : 128;
        } else { d[j] = d[j + 1] = d[j + 2] = 0; d[j + 3] = !showAll && !(seen[n] & bit) ? 60 : 0; }
    }
    layerCtx.putImageData(pixels, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(smallMap(S.winter), 0, 0, SIZE, SIZE);
    ctx.drawImage(layer, 0, 0, SIZE, SIZE);
    for (const t of knownTowns()) {
        const r = t.isCastle ? 5 : 2.6, x = (t.x + 0.5) * k, y = (t.y + 0.5) * k;
        ctx.fillStyle = '#10161d'; ctx.fillRect(x - r - 1, y - r - 1, 2 * r + 2, 2 * r + 2);
        ctx.fillStyle = t.owner < 0 ? '#b5ab9b' : t.isCastle ? '#ffe9a8' : '#ffffff'; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    // Vzácná místa jako kosočtverce v barvě toho, kdo je drží, a poklad jako blikající zlatý bod
    for (const p of S.places) {
        if (!showAll && !isExplored(viewer, p.x, p.y)) continue;
        const x = (p.x + 0.5) * k, y = (p.y + 0.5) * k, dot = (r, color) => { ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); ctx.fill(); };
        dot(7, '#10161d'); dot(5.6, '#ffe9a8'); dot(3.6, p.owner < 0 ? '#6b5a35' : S.players[p.owner].color);
    }
    for (const q of S.squads) {
        if (q.inTown || (!showAll && !canSee(viewer, q))) continue;
        ctx.beginPath(); ctx.arc((q.x + 0.5) * k, (q.y + 0.5) * k, isSoldier(q) ? 3.4 : 2.2, 0, 7);
        ctx.fillStyle = S.players[q.owner].color; ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = '#ffffff'; ctx.stroke();
    }
    if (S.treasure) {
        const x = (S.treasure.x + 0.5) * k, y = (S.treasure.y + 0.5) * k, wave = (now / 1100) % 1;
        ctx.strokeStyle = `rgba(255,215,94,${1 - wave})`; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(x, y, 4 + wave * 13, 0, 7); ctx.stroke();
        ctx.beginPath(); ctx.arc(x, y, 4.6, 0, 7); ctx.fillStyle = '#ffd75e'; ctx.fill(); ctx.lineWidth = 1.6; ctx.strokeStyle = '#3a2706'; ctx.stroke();
    }
    for (const p of pings) { const age = Math.max(0, now - p.at) / 1500; if (age > 3) continue; ctx.strokeStyle = `rgba(255,80,60,${1 - age / 3})`; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(p.x * k, p.y * k, 5 + (age % 1) * 16, 0, 7); ctx.stroke(); }
    ctx.strokeStyle = '#fff3c9'; ctx.lineWidth = 1.6; ctx.strokeRect(view.x * k, view.y * k, view.width / view.cell * k, view.height / view.cell * k);
}
