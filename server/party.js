// Stage 8: parties of up to 4 players. world.js calls in here with a few small hooks:
//   handle()     -> partyMessage() for partyInvite / partyAccept / partyNo / partyLeave
//   chat         -> partyChat() for lines starting with "/p "
//   tick()       -> partyTick() once per tick (positions and health to members, dropping long-gone members)
//   killMob()    -> lootOwner() picks who gets the drops, shareKill() splits bonus XP among members nearby
//   fight code   -> noteDmg() counts each player's damage on a monster
// Parties live only while the server runs. Someone who logs out stays in the party for 5 minutes.

export const PARTY_MAX = 4;
export const SHARE_RANGE = 12;          // tiles: members this close to a kill share its XP
const INVITE_SECONDS = 30;
const AWAY_SECONDS = 300;               // logged out this long: dropped from the party
const SHARE_XP_PER_HP = 3;              // bonus XP pool for a party kill, per point of the monster's health
const SECS = (n) => Math.round(n * 5);  // the world ticks every 200 ms

const send = (p, m) => { if (p && p.ws && p.ws.readyState === 1) p.ws.send(JSON.stringify(m)); };
const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const byAcct = (w, acct) => { const s = w.byAccount.get(acct); return s && s.player && !s.player.gone ? s.player : null; };

// The party this account is in, or null.
export function partyOf(w, p) {
  const id = w.partyIdOf.get(p.acct);
  return id ? w.parties.get(id) || null : null;
}
export function sameParty(w, p, q) {
  const a = w.partyIdOf.get(p.acct);
  return !!a && a === w.partyIdOf.get(q.acct);
}
// Members of p's party who are online (p included), or [p] alone.
export function onlineMembers(w, p) {
  const pt = partyOf(w, p);
  if (!pt) return [p];
  return pt.members.map((m) => byAcct(w, m.acct)).filter(Boolean);
}

export function initParty(w) {
  if (w.parties) return;
  w.parties = new Map();     // id -> { id, leader, members: [{ acct, name, awayAt }] }
  w.partyIdOf = new Map();   // acct -> party id
  w.nextParty = 1;
}

function partyState(w, pt) {
  return {
    t: 'party',
    leader: pt.leader,
    members: pt.members.map((m) => {
      const q = byAcct(w, m.acct);
      return q ? { acct: m.acct, name: q.name, id: q.id, zone: q.zone.split('~')[0], x: q.x, y: q.y, hp: q.hp, max: w.maxHp(q) }
        : { acct: m.acct, name: m.name, id: null };
    }),
  };
}
function sendState(w, pt) {
  const st = partyState(w, pt);
  for (const m of pt.members) send(byAcct(w, m.acct), st);
}
function tellParty(w, pt, text, except) {
  for (const m of pt.members) { const q = byAcct(w, m.acct); if (q && q !== except) w.game(q, text); }
}

function leave(w, acct, why) {
  const pt = w.parties.get(w.partyIdOf.get(acct));
  if (!pt) return;
  const m = pt.members.find((x) => x.acct === acct);
  pt.members = pt.members.filter((x) => x.acct !== acct);
  w.partyIdOf.delete(acct);
  send(byAcct(w, acct), { t: 'party', members: [] });
  if (pt.members.length < 2) {
    for (const r of pt.members) {
      w.partyIdOf.delete(r.acct);
      const q = byAcct(w, r.acct);
      send(q, { t: 'party', members: [] });
      if (q) w.game(q, 'Your party has broken up.');
    }
    w.parties.delete(pt.id);
    return;
  }
  if (pt.leader === acct) pt.leader = pt.members[0].acct;
  tellParty(w, pt, `${m ? m.name : 'Someone'} ${why}.`);
  sendState(w, pt);
}

export function partyMessage(w, p, m) {
  initParty(w);
  const findP = (id) => w.online().find((q) => q.id === id);
  switch (m.t) {
    case 'partyInvite': {
      const q = findP(m.id);
      if (!q || q === p) return;
      if (w.tickNo < (p.nextPartyInvite || 0)) return;
      p.nextPartyInvite = w.tickNo + SECS(2);
      const mine = partyOf(w, p);
      if (mine && mine.leader !== p.acct) return w.game(p, 'Only the party leader can invite people.');
      if (mine && mine.members.length >= PARTY_MAX) return w.game(p, `A party can have at most ${PARTY_MAX} players.`);
      if (partyOf(w, q)) return w.game(p, mine && sameParty(w, p, q) ? `${q.name} is already in your party.` : `${q.name} is already in a party.`);
      q.partyAsk = { acct: p.acct, until: w.tickNo + SECS(INVITE_SECONDS) };
      send(q, { t: 'partyAsk', id: p.id, name: p.name });
      w.game(q, `${p.name} invites you to join their party.`);
      w.game(p, `You invite ${q.name} to your party.`);
      return;
    }
    case 'partyAccept': {
      const ask = p.partyAsk;
      p.partyAsk = null;
      const q = findP(m.id);
      if (!ask || !q || q.acct !== ask.acct || w.tickNo > ask.until) return w.game(p, 'That invitation has run out.');
      if (partyOf(w, p)) return w.game(p, 'Leave your party first.');
      let pt = partyOf(w, q);
      if (pt && pt.leader !== q.acct) return w.game(p, 'That invitation is no longer good.');
      if (!pt) {
        pt = { id: w.nextParty++, leader: q.acct, members: [{ acct: q.acct, name: q.name }] };
        w.parties.set(pt.id, pt);
        w.partyIdOf.set(q.acct, pt.id);
      }
      if (pt.members.length >= PARTY_MAX) return w.game(p, 'That party is full.');
      pt.members.push({ acct: p.acct, name: p.name });
      w.partyIdOf.set(p.acct, pt.id);
      tellParty(w, pt, `${p.name} has joined the party.`, p);
      w.game(p, `You join ${q.name}'s party. Type /p before a message to talk to the party only.`);
      sendState(w, pt);
      return;
    }
    case 'partyNo': {
      const ask = p.partyAsk;
      p.partyAsk = null;
      const q = ask && byAcct(w, ask.acct);
      if (q) w.game(q, `${p.name} turns down your invitation.`);
      return;
    }
    case 'partyLeave': {
      if (!partyOf(w, p)) return;
      leave(w, p.acct, 'has left the party');
      w.game(p, 'You leave the party.');
      return;
    }
  }
}

// "/p hello" talks to the party only. Returns true when it handled the line.
export function partyChat(w, p, text) {
  initParty(w);
  if (!/^\/p\s/i.test(text)) return false;
  const body = text.replace(/^\/p\s+/i, '');
  const pt = partyOf(w, p);
  if (!pt) { w.game(p, 'You are not in a party. Right-click a player to invite them.'); return true; }
  if (!body) return true;
  for (const m of pt.members) send(byAcct(w, m.acct), { t: 'chat', id: p.id, name: p.name, text: body, party: true });
  return true;
}

export function partyTick(w) {
  initParty(w);
  if (w.tickNo % 5) return;   // once a second
  for (const pt of [...w.parties.values()]) {
    for (const m of [...pt.members]) {
      if (byAcct(w, m.acct)) { m.awayAt = null; continue; }
      m.awayAt ??= w.tickNo;
      if (w.tickNo - m.awayAt >= SECS(AWAY_SECONDS)) leave(w, m.acct, 'has been away too long and leaves the party');
    }
    if (w.parties.has(pt.id)) sendState(w, pt);
  }
}

// Logging back in: you are still in your party (if it's still there).
export function partyGreet(w, p) {
  initParty(w);
  const pt = partyOf(w, p);
  if (!pt) return;
  tellParty(w, pt, `${p.name} is back.`, p);
  sendState(w, pt);
}

// ---------- fights ----------
export function noteDmg(mob, p, dmg) {
  if (!dmg) return;
  const by = (mob.dmgBy ||= new Map());
  by.set(p.acct, (by.get(p.acct) || 0) + dmg);
}
// Drops go to whoever did the most damage and is still here; the killer when nobody else counts.
export function lootOwner(w, mob, killer) {
  let best = killer, most = -1;
  for (const [acct, n] of mob.dmgBy || []) {
    const q = byAcct(w, acct);
    if (q && q.zone === mob.zone && q.hp > 0 && n > most) { best = q; most = n; }
  }
  return best;
}
// Party members near a kill share a pool of bonus XP, in the combat skill each last used.
export function shareKill(w, mob, killer, hp) {
  initParty(w);
  const pt = partyOf(w, killer);
  if (!pt) return;
  const near = onlineMembers(w, killer).filter((q) => q.zone === mob.zone && q.hp > 0 && cheb(q, mob) <= SHARE_RANGE);
  if (near.length < 2) return;
  const each = Math.max(1, Math.round((hp * SHARE_XP_PER_HP) / near.length));
  for (const q of near) w.giveXp(q, q.lastStyle || 'offense', each);
}

export function partyLeaveOnQuit(w, p) {
  // Nothing to do right away: partyTick drops members who stay away too long.
  initParty(w);
  const pt = partyOf(w, p);
  if (pt) tellParty(w, pt, `${p.name} has logged out.`, p);
}
