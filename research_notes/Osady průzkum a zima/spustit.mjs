// Pustí zkušební verzi na tomhle počítači: node "research_notes/Osady průzkum a zima/spustit.mjs"
import net from 'node:net'; import { fileURLToPath } from 'node:url';
const port = process.argv[2] || '8145';
const isBusy = await new Promise(done => { const s = net.connect(+port, '127.0.0.1', () => { s.destroy(); done(true); }); s.on('error', () => done(false)); });
if (isBusy) {
    console.log(`Na http://localhost:${port}/ už něco běží, nejspíš právě tahle hra. Otevři to v prohlížeči, nebo přidej za příkaz jiný port, třeba 8150.`);
    process.exit();
}
process.env.HRA = fileURLToPath(new URL('./hra', import.meta.url));
process.argv[2] = port;
await import(new URL('../Mechaniky a balanc Pixelové říše/simulator/testy_hry/server.mjs', import.meta.url).href);
console.log(`Zkušební verze: http://localhost:${port}/   (konec: Ctrl + C)`);
