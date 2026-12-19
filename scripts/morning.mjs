// Opens Job Finder in the default browser so it runs its daily scan, if the daily scan is switched on in Settings.
// Run once a day by the optional morning task (see install.sh / install.ps1).
// Skips opening when a Job Finder tab is already open (that tab scans on its own),
// and does nothing if Job Finder isn't running.
import { spawn } from 'child_process';

const UI_PORT = Number(process.env.JF_UI_PORT) || 4173;
const url = `http://localhost:${UI_PORT}/?scan=1`;

let ageSec = null;
try {
  const r = await fetch(`http://localhost:${UI_PORT + 1}/api/heartbeat`, { signal: AbortSignal.timeout(5000) });
  ({ ageSec } = await r.json());
} catch {
  console.log('Job Finder is not running, so there is nothing to open.');
  process.exit(0);
}

// Nothing starts by itself unless the daily scan is switched on in Settings (the page keeps a copy of that switch
// in the store). No copy yet, or off: leave it alone.
let dailyOn = false;
try {
  const r = await fetch(`http://localhost:${UI_PORT + 1}/api/store/jf_auto_scan`, { signal: AbortSignal.timeout(5000) });
  dailyOn = (await r.json()) === true;
} catch { /* treated as off */ }
if (!dailyOn) {
  console.log('The daily scan is switched off in Settings, so nothing was opened.');
  process.exit(0);
}

if (ageSec != null && ageSec < 180) {
  console.log('A Job Finder tab is already open; it will run the daily scan itself.');
  process.exit(0);
}

const [cmd, args] = process.platform === 'darwin' ? ['open', [url]]
  : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]]
  : ['xdg-open', [url]];
spawn(cmd, args, { stdio: 'ignore', detached: true }).unref();
console.log(`Opened ${url}`);
