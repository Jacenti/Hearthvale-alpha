// Stage 7: the market board in Port Saltmere. Players list items from their bag at a price each;
// anyone can buy them, even while the seller is offline. Coins from sales wait at the board.
//
// Every trade changes two things at once: the listing (or the waiting coins) in the market tables,
// and the player's bag in their save. Both are written in one SQLite transaction, so a crash can
// never duplicate or lose items or coins. If the write fails, the bag is put back as it was.
import { isNextTo } from '../shared/map.js';
import { ITEMS, BAG_SLOTS, roomFor, addItem, removeItem, countItem, unnote, deliverAs, roomForAny } from '../shared/game.js';

export const MARKET = {
  maxListings: 10,        // per player
  maxPrice: 1_000_000,    // coins per item
  maxQty: 100_000,        // items per listing
  maxTotal: 1_000_000_000, // qty x price, so a sale always fits in a coin stack
};

const okInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const nameOf = (id) => ITEMS[id]?.name || id;
const send = (ws, msg) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg)); };
const fmt = (n) => n.toLocaleString('en-US');
const ACTION_GAP_MS = 120;

export class Market {
  constructor(world) {
    this.world = world;
    this.db = world.db;
    this.listings = new Map();   // id -> { id, sellerId, seller, item, qty, price }
    for (const r of this.db.market.all()) {
      // Drop anything a later version no longer knows, rather than show a broken listing.
      if (!ITEMS[r.item] || r.item === 'coins' || !(r.qty > 0)) continue;
      this.listings.set(r.id, { id: r.id, sellerId: r.seller_id, seller: r.seller, item: r.item, qty: r.qty, price: r.price });
    }
  }

  // ---------- window ----------
  open(p, o) {
    this.world.closeBank(p);
    this.world.closeShop(p);
    p.market = o;
    send(p.ws, { t: 'marketOpen' });
    this.sendState(p);
    const coins = this.db.market.coins(p.acct);
    this.world.game(p, coins
      ? `The market board. ${fmt(coins)} coins from your sales are waiting here for you.`
      : 'The market board. Buy what others have listed, or list items from your bag.');
  }

  close(p) {
    if (!p.market) return;
    p.market = null;
    send(p.ws, { t: 'marketClose' });
  }

  sendState(p) {
    if (!p.market) return;
    const listings = [...this.listings.values()].map((l) => ({
      id: l.id, seller: l.seller, item: l.item, qty: l.qty, price: l.price, mine: l.sellerId === p.acct,
    }));
    send(p.ws, { t: 'market', listings, coins: this.db.market.coins(p.acct), max: MARKET.maxListings });
  }

  refreshAll() {
    for (const q of this.world.online()) if (q.market) this.sendState(q);
  }

  // On login: say if sales came in while they were away.
  greet(p) {
    const coins = this.db.market.coins(p.acct);
    if (coins) this.world.game(p, `You have ${fmt(coins)} coins waiting at the Port Saltmere market board.`);
  }

  // ---------- messages ----------
  // Returns true when the message was a market one.
  handle(p, m) {
    if (typeof m.t !== 'string' || !m.t.startsWith('market')) return false;
    if (m.t === 'marketClose') { this.close(p); return true; }
    if (!p.market) return true;
    if (!isNextTo(p.market, p.x, p.y)) { this.close(p); return true; }
    const now = Date.now();
    if (now - (p.marketAt || 0) < ACTION_GAP_MS) return true;
    p.marketAt = now;
    switch (m.t) {
      case 'marketList': this.list(p, m); break;
      case 'marketBuy': this.buy(p, m); break;
      case 'marketCancel': this.cancel(p, m); break;
      case 'marketCollect': this.collect(p); break;
      case 'marketRefresh': this.sendState(p); break;
    }
    return true;
  }

  // Changes the bag (change), then writes the market rows (write) and the player's save together.
  // If anything fails the bag goes back as it was and nothing is written.
  commit(p, change, write) {
    const snap = p.bag.map((s) => s && { ...s });
    try {
      change();
      this.db.tx(() => {
        write();
        p.dirty = true;
        this.world.save(p);
        if (p.dirty) throw new Error('player save failed');
      });
      return true;
    } catch (e) {
      console.error('market trade failed:', e);
      for (let i = 0; i < snap.length; i++) p.bag[i] = snap[i];
      p.dirty = true;
      this.world.sendBag(p);
      this.world.game(p, 'The market board is busy. Try again in a moment.');
      return false;
    }
  }

  list(p, m) {
    if (!okInt(m.slot, 0, BAG_SLOTS - 1) || !p.bag[m.slot]) return;
    const id = p.bag[m.slot].id, item = unnote(id);   // notes are listed as the item itself
    if (id === 'coins' || ITEMS[id]?.noTrade) return this.world.game(p, "You can't list that on the market.");
    if (!okInt(m.price, 1, MARKET.maxPrice)) return this.world.game(p, `Prices are 1 to ${fmt(MARKET.maxPrice)} coins each.`);
    if (!okInt(m.n, 1, MARKET.maxQty)) return this.world.game(p, 'Pick how many to list.');
    const mine = [...this.listings.values()].filter((l) => l.sellerId === p.acct).length;
    if (mine >= MARKET.maxListings) return this.world.game(p, `You can have at most ${MARKET.maxListings} listings at once.`);
    const n = Math.min(m.n, countItem(p.bag, id), Math.floor(MARKET.maxTotal / m.price));
    if (n <= 0) return;
    let newId = 0;
    const ok = this.commit(p,
      () => { removeItem(p.bag, id, n); },
      () => { newId = this.db.market.insert(p.acct, p.name, item, n, m.price); });
    if (!ok) return;
    this.listings.set(newId, { id: newId, sellerId: p.acct, seller: p.name, item, qty: n, price: m.price });
    this.world.sendBag(p);
    this.world.game(p, `You list ${n} ${lower(nameOf(item))} at ${fmt(m.price)} coins each.`);
    const line = `Market: ${p.name} listed ${n} ${lower(nameOf(item))} at ${fmt(m.price)} each.`;
    for (const q of this.world.online()) if (q !== p && q.zone === 'saltmere') this.world.game(q, line);
    this.refreshAll();
  }

  buy(p, m) {
    const l = this.listings.get(m.id);
    if (!l) { this.world.game(p, 'That listing is gone.'); return this.sendState(p); }
    if (l.sellerId === p.acct) return this.world.game(p, "You can't buy your own listing. Cancel it to take the items back.");
    if (!okInt(m.n, 1, MARKET.maxQty)) return;
    const have = countItem(p.bag, 'coins');
    let n = Math.min(m.n, l.qty, Math.floor(have / l.price));
    if (n <= 0) return this.world.game(p, `You need ${fmt(l.price)} coins to buy that.`);
    // Paying can free a slot, so check the room in a copy of the bag after the coins are gone.
    for (;;) {
      const test = p.bag.map((s) => s && { ...s });
      removeItem(test, 'coins', n * l.price);
      const room = roomForAny(test, l.item);   // more than fits comes as notes
      if (room >= n) break;
      n = Math.min(n - 1, room);
      if (n <= 0) return this.world.game(p, 'Your bag is full.');
    }
    const cost = n * l.price;
    const left = l.qty - n;
    let as = l.item;
    const sellerCoins = this.db.market.coins(l.sellerId) + cost;
    const ok = this.commit(p,
      () => { removeItem(p.bag, 'coins', cost); as = deliverAs(p.bag, l.item, n); addItem(p.bag, as, n); },
      () => { this.db.market.setQty(l.id, left); this.db.market.setCoins(l.sellerId, sellerCoins); });
    if (!ok) return;
    if (left > 0) l.qty = left; else this.listings.delete(l.id);
    this.world.sendBag(p);
    this.world.game(p, `You buy ${n} ${lower(nameOf(l.item))} from ${l.seller} for ${fmt(cost)} coins.${as !== l.item ? ' They come as notes: bank them to use them.' : ''}`);
    const seller = this.world.online().find((q) => q.acct === l.sellerId);
    if (seller) this.world.game(seller, `Market: ${p.name} bought ${n} of your ${lower(nameOf(l.item))} for ${fmt(cost)} coins. Collect them at the board.`);
    this.refreshAll();
  }

  cancel(p, m) {
    const l = this.listings.get(m.id);
    if (!l || l.sellerId !== p.acct) return this.sendState(p);
    const n = Math.min(l.qty, roomForAny(p.bag, l.item));
    if (n <= 0) return this.world.game(p, 'Your bag is full.');
    const left = l.qty - n;
    const ok = this.commit(p,
      () => { addItem(p.bag, deliverAs(p.bag, l.item, n), n); },
      () => { this.db.market.setQty(l.id, left); });
    if (!ok) return;
    if (left > 0) l.qty = left; else this.listings.delete(l.id);
    this.world.sendBag(p);
    this.world.game(p, left > 0
      ? `You take back ${n} ${lower(nameOf(l.item))}. Your bag is full: ${left} are still listed.`
      : `You take back ${n} ${lower(nameOf(l.item))} and remove the listing.`);
    this.refreshAll();
  }

  collect(p) {
    const coins = this.db.market.coins(p.acct);
    if (!coins) return this.world.game(p, 'No coins are waiting for you.');
    const n = Math.min(coins, roomFor(p.bag, 'coins'));
    if (n <= 0) return this.world.game(p, 'You have no room for the coins.');
    const ok = this.commit(p,
      () => { addItem(p.bag, 'coins', n); },
      () => { this.db.market.setCoins(p.acct, coins - n); });
    if (!ok) return;
    this.world.sendBag(p);
    this.world.game(p, `You collect ${fmt(n)} coins from your sales.`);
    this.sendState(p);
  }
}
