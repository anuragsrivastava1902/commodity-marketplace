// `npm run dev:lan` starts the backend and the website so that a PHONE on the same Wi-Fi can open them.
//
// What it does (no file is changed):
//   1. finds the Wi-Fi / LAN address of this computer (for example 192.168.1.74),
//   2. starts the backend with CORS_ORIGIN set to http://<that address>:5173,
//   3. starts the website with --host (so it listens on the network) and with
//      VITE_API_URL set to http://<that address>:4000.
// The values are passed as environment variables. They win over backend/.env and frontend/.env,
// so your normal `npm run dev` still works as before.
//
// Use:  npm run dev:lan            (finds the address itself)
//       npm run dev:lan -- 192.168.1.50   (use this address)
//       npm run dev:lan -- --dry   (only show what it would do)
import { spawn } from 'node:child_process';
import os from 'node:os';

const BACKEND_PORT = 4000;
const FRONTEND_PORT = 5173;

const args = process.argv.slice(2);
const dry = args.includes('--dry');
const given = args.find((a) => /^\d{1,3}(\.\d{1,3}){3}$/.test(a));

// Docker, VPN and virtual cards are not the Wi-Fi. Phones cannot reach them.
const SKIP_NAME = /^(lo|docker|br-|veth|virbr|tun|tap|tailscale|zt|wg|vmnet|vboxnet)/i;
const isPrivate = (ip) =>
  /^192\.168\./.test(ip) || /^10\./.test(ip) || /^172\.(1[6-9]|2\d|3[01])\./.test(ip);

function findAddress() {
  const found = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    if (SKIP_NAME.test(name)) continue;
    for (const item of list ?? []) {
      if (item.family === 'IPv4' && !item.internal && isPrivate(item.address)) {
        found.push({ name, ip: item.address });
      }
    }
  }
  // 192.168.x.x is the usual home Wi-Fi, so it comes first.
  found.sort((a, b) => Number(b.ip.startsWith('192.168.')) - Number(a.ip.startsWith('192.168.')));
  return found;
}

const candidates = findAddress();
const ip = given ?? candidates[0]?.ip;

if (!ip) {
  console.error(
    '\nCould not find a Wi-Fi / LAN address. Is this computer connected to the Wi-Fi?\n' +
      'You can give the address yourself:  npm run dev:lan -- 192.168.1.50\n',
  );
  process.exit(1);
}

const site = `http://${ip}:${FRONTEND_PORT}`;
const api = `http://${ip}:${BACKEND_PORT}`;

console.log(`
Phone test mode
  Address used : ${ip}${given ? ' (given by you)' : candidates[0] ? ` (${candidates[0].name})` : ''}
  Open on the PHONE and on this PC:  ${site}
  Backend check on the phone:        ${api}/api/v1/health
${
  candidates.length > 1 && !given
    ? `  Other addresses found: ${candidates
        .slice(1)
        .map((c) => `${c.ip} (${c.name})`)
        .join(', ')}  (use one with: npm run dev:lan -- <address>)\n`
    : ''
}
Open the PC browser on ${site} too (not localhost): the backend allows one website address only.
If the phone cannot open it: same Wi-Fi? firewall? (sudo ufw allow ${FRONTEND_PORT}/tcp ; sudo ufw allow ${BACKEND_PORT}/tcp)
`);

if (dry) {
  console.log('Dry run: nothing was started.');
  process.exit(0);
}

const env = {
  ...process.env,
  CORS_ORIGIN: site,
  VITE_API_URL: api,
};

// concurrently is already a dev tool of this project. --strictPort makes the website fail loudly
// if 5173 is busy (otherwise it would move to another port and the backend would refuse it).
// It is started directly (not through npx), so a stop signal reaches it and it stops both servers.
const child = spawn(
  new URL('../node_modules/.bin/concurrently', import.meta.url).pathname,
  [
    '--kill-others-on-fail',
    '-n',
    'backend,frontend',
    '-c',
    'blue,green',
    'npm run dev --prefix backend',
    `npm run dev --prefix frontend -- --host --strictPort --port ${FRONTEND_PORT}`,
  ],
  { stdio: 'inherit', env },
);

for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
child.on('exit', (code) => process.exit(code ?? 0));
