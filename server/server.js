// Game server: serves the game page and runs the live world over WebSockets.
// Start with: npm start   (PORT, HOST and DB_PATH can be set in the environment)
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { openDb } from './db.js';
import { World } from './world.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.HOST || '127.0.0.1'; // only this PC; friends come in through the Cloudflare tunnel
const DB_PATH = process.env.DB_PATH || path.join(ROOT, 'data', 'game.db');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};
// URL prefix -> folder. Only these two folders are ever served.
const STATIC = [
  ['/shared/', path.join(ROOT, 'shared')],
  ['/', path.join(ROOT, 'public')],
];

async function serveStatic(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405).end();
    return;
  }
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    res.writeHead(400).end();
    return;
  }
  if (pathname === '/') pathname = '/index.html';
  for (const [prefix, dir] of STATIC) {
    if (!pathname.startsWith(prefix)) continue;
    const file = path.resolve(dir, pathname.slice(prefix.length));
    if (!file.startsWith(dir + path.sep)) break;
    const type = MIME[path.extname(file).toLowerCase()];
    if (!type) break;
    try {
      const body = await readFile(file);
      res.writeHead(200, {
        'Content-Type': type,
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(req.method === 'HEAD' ? undefined : body);
      return;
    } catch {
      break;
    }
  }
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found');
}

const db = openDb(DB_PATH);
const world = new World(db);
const server = http.createServer((req, res) => {
  serveStatic(req, res).catch(() => { if (!res.headersSent) res.writeHead(500).end(); });
});
const wss = new WebSocketServer({ server, maxPayload: 4096 });
wss.on('connection', (ws) => world.connect(ws));

server.listen(PORT, HOST, () => {
  console.log(`Hearthvale server running: http://localhost:${PORT}`);
  console.log(`Saving to ${DB_PATH}`);
});

let stopping = false;
function stop() {
  if (stopping) return;
  stopping = true;
  console.log('Saving and shutting down...');
  world.shutdown();
  for (const c of wss.clients) c.close(1001, 'Server shutting down');
  db.close();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1000).unref();
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
