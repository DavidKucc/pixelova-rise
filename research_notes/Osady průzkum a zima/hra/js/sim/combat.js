// Boj: ztráty podle délky dotyku, druhu vojska, boku a místa. Lučištníci střílejí na dálku.
import * as C from './config.js';
import { S, say, far, isSoldier } from './state.js';
import { terrain, at, FORD } from './map.js';
import { canSee, isHidden } from './vision.js';
import { removeSquad } from './squads.js';

/** Kolikrát větší ztráty má oddíl tam, kde stojí. Pod 1 je krytý. */
export function groundLoss(q) {
    const forest = q.kind === 'horse' ? 1 + (C.FOREST_HORSE - 1) * q.inForest : 1 - C.FOREST_COVER * q.inForest;
    return forest * (terrain[at(q.x, q.y)] === FORD ? C.FORD_LOSS : 1) * (1 - (q.kind !== 'horse' && q.still >= C.COVER_AFTER ? C.COVER : 0));
}

// Čelo oddílu je u nejdelšího dotyku. Kdo tlačí z výrazně jiné strany, útočí z boku.
function assessFlank(q) {
    q.flank = 0;
    if (q.contacts.length < 2) { q.front = q.contacts[0]?.enemy || null; return; }
    let front = q.contacts[0], last = null;
    for (const c of q.contacts) { if (c.edges > front.edges) front = c; if (c.enemy === q.front) last = c; }
    if (last && last.edges >= front.edges / 2) front = last;
    q.front = front.enemy;
    const fx = front.enemy.x - q.x, fy = front.enemy.y - q.y, fl = Math.hypot(fx, fy) || 1;
    let units = 0;
    for (const c of q.contacts) {
        if (c === front) continue;
        const dx = c.enemy.x - q.x, dy = c.enemy.y - q.y;
        if ((dx * fx + dy * fy) / (fl * (Math.hypot(dx, dy) || 1)) < C.FLANK_COS) units += c.enemy.units * (c.enemy.kind === 'horse' ? 1.8 : 1);
    }
    q.flank = Math.min(1, units / (0.6 * q.units));
}

function shoot(q, dt) {
    q.target = null;
    if (q.kind !== 'bow' || q.contactN > 0 || q.isMoving && q.order.type === 'move') return;
    let bestDist = C.BOW_RANGE + 2.5;
    for (const foe of S.squads) {
        const d = far(q, foe);
        if (foe.owner === q.owner || d >= bestDist || !canSee(q.owner, foe)) continue;
        bestDist = d; q.target = foe;
    }
    if (!q.target) return;
    const foe = q.target;
    foe.loss += q.units * C.BOW_RATE * C.ARROWS[foe.kind] * groundLoss(foe) * dt * (q.ambush > 0 ? C.AMBUSH : 1);
    foe.shotAt = S.time;
    q.volley = (q.volley || 0) - dt;
    if (q.volley <= 0) { q.volley = 1.1; S.shots.push({ x: q.x, y: q.y, tx: foe.x, ty: foe.y, n: Math.ceil(q.units / 3), at: S.time, owner: q.owner }); }
    if (Math.abs(foe.x - q.x) > 0.5) q.facing = foe.x > q.x ? 1 : -1;
}

export function stepCombat(dt) {
    for (const q of S.squads) {
        q.loss = 0;
        assessFlank(q);
        // Kdo byl v lese schovaný a teď se pere, překvapil
        if (isHidden(q)) q.wasHidden = true;
        else if (q.wasHidden) { q.wasHidden = false; if (q.contactN > 0 || q.target) { q.ambush = C.AMBUSH_TIME; say('ambush', q.owner, q.x, q.y, 'Přepad!'); } }
        q.ambush = Math.max(0, q.ambush - dt);
    }
    for (const q of S.squads) shoot(q, dt);
    for (const q of S.squads) {
        if (q.contactN === 0) continue;
        const mine = new Map(); // kolik vojáků které strany se dotýká oddílu
        for (const { enemy } of q.contacts) mine.set(enemy.owner, (mine.get(enemy.owner) || 0) + enemy.units);
        q.pressure = mine;
    }
    for (const q of S.squads) for (const { enemy, edges } of q.contacts) {
        const theirs = Math.sqrt(q.pressure.get(enemy.owner) || enemy.units), ours = Math.sqrt(enemy.pressure?.get(q.owner) || q.units);
        q.loss += C.EDGE_LOSS * edges * C.MELEE[q.kind][enemy.kind] * groundLoss(q) * (1 + (C.FLANK - 1) * Math.max(q.flank, q.leaves ? 1 : 0))
            * 2 * theirs / (ours + theirs) * (enemy.ambush > 0 ? C.AMBUSH : 1) * dt;
    }
    for (const q of [...S.squads]) {
        q.units -= q.isTrained ? q.loss * C.TRAINED : q.loss;
        q.lossRate = (q.lossRate || 0) * 0.9 + q.loss / dt * 0.1;
        if (q.units > 0.5) continue;
        say('fallen', q.owner, q.x, q.y, isSoldier(q) ? `Oddíl padl: ${C.KINDS[q.kind].name.toLowerCase()}` : 'Zvěd padl', { squad: q });
        S.players[q.owner].lost = (S.players[q.owner].lost || 0) + 1;
        removeSquad(q);
    }
}
