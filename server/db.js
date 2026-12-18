// Accounts and saved progress, in one SQLite file (Node's built-in node:sqlite).
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCb);
const KEY_LEN = 64;

export function openDb(file) {
  mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS players (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      name_key TEXT NOT NULL UNIQUE,
      salt BLOB NOT NULL,
      hash BLOB NOT NULL,
      look INTEGER NOT NULL DEFAULT 0,
      x INTEGER,
      y INTEGER,
      created_at INTEGER NOT NULL,
      last_seen INTEGER
    );
  `);
  // Stage 2 added bag, bank, skills and quests, kept together as one JSON column.
  const cols = db.prepare('PRAGMA table_info(players)').all().map((c) => c.name);
  if (!cols.includes('data')) db.exec('ALTER TABLE players ADD COLUMN data TEXT');
  // Stage 7: the Port Saltmere market board. Listings hold the items; coins from sales wait to be collected.
  db.exec(`
    CREATE TABLE IF NOT EXISTS market_listings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      seller_id INTEGER NOT NULL,
      seller TEXT NOT NULL,
      item TEXT NOT NULL,
      qty INTEGER NOT NULL,
      price INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS market_coins (
      acct INTEGER PRIMARY KEY,
      coins INTEGER NOT NULL DEFAULT 0
    );
  `);
  const mq = {
    all: db.prepare('SELECT id, seller_id, seller, item, qty, price, created_at FROM market_listings ORDER BY id'),
    insert: db.prepare('INSERT INTO market_listings (seller_id, seller, item, qty, price, created_at) VALUES (?, ?, ?, ?, ?, ?)'),
    setQty: db.prepare('UPDATE market_listings SET qty = ? WHERE id = ?'),
    del: db.prepare('DELETE FROM market_listings WHERE id = ?'),
    coins: db.prepare('SELECT coins FROM market_coins WHERE acct = ?'),
    setCoins: db.prepare('INSERT INTO market_coins (acct, coins) VALUES (?, ?) ON CONFLICT(acct) DO UPDATE SET coins = excluded.coins'),
  };

  const q = {
    byKey: db.prepare('SELECT * FROM players WHERE name_key = ?'),
    insert: db.prepare(
      'INSERT INTO players (name, name_key, salt, hash, look, x, y, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ),
    save: db.prepare('UPDATE players SET x = ?, y = ?, data = ?, last_seen = ? WHERE id = ?'),
    setLook: db.prepare('UPDATE players SET look = ? WHERE id = ?'),
    all: db.prepare('SELECT name, data FROM players'),
  };

  return {
    async register(name, pass, look, spawn) {
      const key = name.toLowerCase();
      if (q.byKey.get(key)) return { err: 'That name is taken.' };
      const salt = randomBytes(16);
      const hash = await scrypt(pass, salt, KEY_LEN);
      try {
        q.insert.run(name, key, salt, hash, look, spawn.x, spawn.y, Date.now());
      } catch {
        return { err: 'That name is taken.' };
      }
      return { row: q.byKey.get(key) };
    },

    async login(name, pass) {
      const row = q.byKey.get(name.toLowerCase());
      // Hash even for unknown names, so a wrong name takes as long as a wrong password.
      const salt = row ? Buffer.from(row.salt) : randomBytes(16);
      const hash = await scrypt(pass, salt, KEY_LEN);
      if (!row || !timingSafeEqual(Buffer.from(row.hash), hash)) return { err: 'Wrong name or password.' };
      return { row };
    },

    setLook(id, look) {
      q.setLook.run(look, id);
    },

    save(id, x, y, data) {
      q.save.run(x, y, JSON.stringify(data), Date.now(), id);
    },

    // Every player's name and saved progress, for the leaderboard.
    allData() {
      return q.all.all();
    },

    // Stage 7 market board storage (see server/market.js).
    market: {
      all: () => mq.all.all(),
      insert: (sellerId, seller, item, qty, price) => Number(mq.insert.run(sellerId, seller, item, qty, price, Date.now()).lastInsertRowid),
      setQty: (id, qty) => (qty > 0 ? mq.setQty.run(qty, id) : mq.del.run(id)),
      coins: (acct) => mq.coins.get(acct)?.coins || 0,
      setCoins: (acct, n) => mq.setCoins.run(acct, n),
    },

    // Runs fn inside one SQLite transaction: everything it writes lands together, or not at all.
    tx(fn) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const r = fn();
        db.exec('COMMIT');
        return r;
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },

    close() {
      db.close();
    },
  };
}
