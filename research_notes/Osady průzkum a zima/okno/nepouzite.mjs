// Najde importy, které soubor nepoužívá, a exporty, které nikdo nebere
import fs from 'node:fs'; import path from 'node:path';
const root = process.argv[2], files = []; (function walk(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) f.isDirectory() ? walk(path.join(d, f.name)) : f.name.endsWith('.js') && files.push(path.join(d, f.name)); })(root);
const text = Object.fromEntries(files.map(f => [f, fs.readFileSync(f, 'utf8')])), used = new Map();
for (const [f, t] of Object.entries(text)) for (const m of t.matchAll(/import\s+(\{[^}]*\}|\* as \w+)\s+from\s+'([^']+)'/g)) {
  const from = path.join(path.dirname(f), m[2]), body = t.replace(/import[^;]*;/g, '');
  if (m[1].startsWith('*')) { const ns = m[1].slice(5); for (const u of body.matchAll(new RegExp(`\\b${ns}\\.(\\w+)`, 'g'))) used.set(from + ':' + u[1], 1); if (!new RegExp(`\\b${ns}\\b`).test(body)) console.log('nepoužitý import', path.relative(root, f), ns); }
  else for (const n of m[1].slice(1, -1).split(',').map(s => s.trim()).filter(Boolean)) { const [orig, local = orig] = n.split(' as '); used.set(from + ':' + orig, 1); if (!new RegExp(`\\b${local}\\b`).test(body)) console.log('nepoužitý import', path.relative(root, f), local); }
}
for (const [f, t] of Object.entries(text)) { const names = [...t.matchAll(/export\s+(?:const|let|function|class)\s+(\w+)/g)].map(m => m[1]).concat([...t.matchAll(/export\s+\{([^}]*)\}/g)].flatMap(m => m[1].split(',').map(s => s.trim()).filter(Boolean))); for (const n of names) if (!used.has(f + ':' + n)) console.log('nikdo nebere', path.relative(root, f), n, (t.match(new RegExp(`\\b${n}\\b`, 'g')) || []).length + '×'); }
