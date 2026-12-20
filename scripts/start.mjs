// Starts the backend proxy server and vite preview together.
// Cleans up both processes on exit.
import { spawn, execSync } from 'child_process';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';
import os from 'os';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const NODE = JSON.stringify(process.execPath);
// Checking every board slug is ~700 requests, so it runs at most once a day rather than on every restart.
const PRUNE_MARK = path.join(os.homedir(), '.job-finder', 'last-prune');
let _lastPrune = 0; try { _lastPrune = fs.statSync(PRUNE_MARK).mtimeMs; } catch {}
if (Date.now() - _lastPrune > 24 * 3600 * 1000) {
  try {
    execSync(`${NODE} scripts/prune-dead-slugs.mjs --write`, { cwd: root, stdio: 'inherit' });
    fs.mkdirSync(path.dirname(PRUNE_MARK), { recursive: true }); fs.writeFileSync(PRUNE_MARK, String(Date.now()));
  } catch (e) { console.warn('Slug check failed, carrying on:', e?.message); }
}
execSync(`${NODE} ${JSON.stringify(path.join('node_modules', 'vite', 'bin', 'vite.js'))} build`, { cwd: root, stdio: 'inherit' });

// Stop a stale copy still listening on our ports. Listeners only: without that, lsof also lists whatever is
// connected to them, and the browser showing the app got killed too.
const UI_PORT = Number(process.env.JF_UI_PORT) || 4173;
process.env.JF_UI_PORT = String(UI_PORT);
process.env.JF_PORT = String(UI_PORT + 1);
if (process.platform !== 'win32') { try { execSync(`lsof -ti:${UI_PORT},${UI_PORT + 1} -sTCP:LISTEN | xargs kill -9`, { cwd: root, stdio: 'ignore' }); } catch {} }
await new Promise(r => setTimeout(r, 500));

// JOBFINDER_NO_OPEN is set when running as a background service
// so logging into the Mac doesn't pop open a browser tab every time — interactive `npm start`
// runs still auto-open as before.
const previewArgs = [path.join('node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(UI_PORT), '--strictPort'];
if (!process.env.JOBFINDER_NO_OPEN) previewArgs.push('--open');

const backend = spawn(process.execPath, ['server.js'], { cwd: root, stdio: 'inherit' });
const preview = spawn(process.execPath, previewArgs, { cwd: root, stdio: 'inherit' });

function shutdown() {
  backend.kill();
  preview.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
backend.on('exit', shutdown);
preview.on('exit', shutdown);
