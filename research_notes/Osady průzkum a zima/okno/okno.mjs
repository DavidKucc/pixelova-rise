// Vlastní neviditelné okno prohlížeče na zkoušky: spustí Edge s prázdným profilem ve složce pokusu a ovládá ho.
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path';
const sleep = ms => new Promise(r => setTimeout(r, ms));
export const ADDRESS = process.env.ADRESA || 'http://localhost:8145/'; // jinou adresu dá proměnná ADRESA
export async function open({ url = ADDRESS, width = 1440, height = 860, port = 9333 } = {}) {
  const profile = path.resolve('profil' + port); fs.rmSync(profile, { recursive: true, force: true, maxRetries: 15, retryDelay: 200 });
  const child = spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, `--window-size=${width},${height}`, '--no-first-run', '--disable-extensions', '--mute-audio', 'about:blank'], { stdio: 'ignore' });
  let list; for (let i = 0; i < 60; i++) { await sleep(150); try { list = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); if (list.some(t => t.type === 'page')) break; } catch {} }
  const ws = new WebSocket(list.find(t => t.type === 'page').webSocketDebuggerUrl); await new Promise(r => { ws.onopen = r; });
  let n = 0; const wait = new Map(), errors = [];
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)?.(d); wait.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text); else if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push('console: ' + d.params.args.map(a => a.value ?? a.description).join(' ')); };
  const send = (method, params = {}) => new Promise(r => { wait.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); });
  await send('Runtime.enable'); await send('Page.enable'); await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url }); await sleep(1500);
  const run = async (code) => { const r = await send('Runtime.evaluate', { expression: `(async () => { ${code} })()`, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result?.result?.value; };
  const shot = async (file, clip) => { const r = await send('Page.captureScreenshot', { ...(file.endsWith('.jpg') ? { format: 'jpeg', quality: 84 } : { format: 'png' }), ...(clip ? { clip: { ...clip, scale: clip.scale || 1 } } : {}) }); fs.writeFileSync(file, Buffer.from(r.result.data, 'base64')); };
  const mouse = async (type, x, y, button = 'left', modifiers = 0, clickCount = 1) => send('Input.dispatchMouseEvent', { type, x, y, button, buttons: type === 'mouseReleased' ? 0 : button === 'right' ? 2 : button === 'left' ? 1 : 0, modifiers, clickCount });
  const click = async (x, y, button = 'left', modifiers = 0) => { await mouse('mouseMoved', x, y, 'none'); await mouse('mousePressed', x, y, button, modifiers); await mouse('mouseReleased', x, y, button, modifiers); };
  const key = async (code, k, modifiers = 0) => { const vk = /^Key([A-Z])$/.exec(code)?.[1].charCodeAt(0) || /^Digit(\d)$/.exec(code)?.[1].charCodeAt(0) || { Escape: 27, Tab: 9, Space: 32 }[code]; for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, code, key: k || code, modifiers, windowsVirtualKeyCode: vk }); };
  const close = async () => { try { await Promise.race([send('Browser.close'), sleep(1500)]); } catch {} ws.close(); await sleep(400); child.kill(); await sleep(200); try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 15, retryDelay: 200 }); } catch {} };
  return { run, shot, click, mouse, key, close, errors, sleep, send };
}
