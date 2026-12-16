// Parties: the online modes that fill empty places with bots (Sniper Deathmatch 8, Online 2v2 4, Online 1v1v1 3).
//
// A party is one channel, 'party:<mode>:<code>'. Whoever joined first is the host (presence carries each member's
// join time), so if the host leaves before the game starts the next one takes over by itself.
// Public parties advertise in 'plist:<mode>' (presence only: code, players, size). Play = join the fullest open
// public party of that mode, or start one if there is none; a lone host keeps looking and moves into an older or
// fuller party if one turns up (two people who press Play at the same moment end up together).
// Private parties don't advertise: only the code gets you in. The host starts the game ('go' with the roster);
// a full party starts by itself.
//
// new Party(mode, size, meta, { onChange, onMsg, onGone })
//   await party.quick() / party.join(code) / party.create(private)
//   party.members (join order), party.isHost, party.code, party.priv, party.setPrivate(on), party.send(k, d), party.leave()
import { joinChannel, myId } from './net.js';
import { newCode } from './lobby.js';

const byJoin = (a, b) => a.t - b.t || (a.id < b.id ? -1 : 1);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class Party {
  constructor(mode, size, meta, cb = {}) {
    this.mode = mode; this.size = size; this.meta = { ...meta, t: Date.now() };
    this.cb = cb; this.ch = null; this.list = null; this.code = null; this.priv = false; this.closed = false;
    this.members = []; this.started = false; this.mergeIv = 0;
  }

  get isHost() { return !!this.members.length && this.members[0].id === myId; }
  get hostId() { return this.members.length ? this.members[0].id : null; }

  // public: join the fullest open party of this mode, or open one
  async quick() {
    for (let tries = 0; tries < 3; tries++) {
      const open = await this.scan(1400);
      if (this.closed) return;
      for (const o of open) {
        try { await this.enter(o.code, { quick: true }); return; } catch (e) { if (this.closed) return; } // full or gone: next
      }
      if (!open.length) break;
    }
    await this.create(false);
  }

  // what public parties of this mode are open right now (fullest first, then oldest)
  async scan(ms) {
    const L = await joinChannel('plist:' + this.mode, { seek: 1 });
    await sleep(ms);
    const out = L.peers.filter((p) => p.code && p.n < p.size && p.open).sort((a, b) => b.n - a.n || a.t - b.t);
    L.leave();
    return out;
  }

  async create(priv) {
    this.priv = !!priv;
    await this.enter(newCode(), { fresh: true });
  }

  // join by code (from the Join box)
  async join(code) { await this.enter(code.toUpperCase(), { byCode: true }); }

  async enter(code, { fresh = false, byCode = false, quick = false } = {}) {
    if (this.ch) { this.ch.leave(); this.ch = null; }
    this.code = code;
    const ch = await joinChannel('party:' + this.mode + ':' + code, { ...this.meta, st: 'lobby', pub: !this.priv });
    if (this.closed) { ch.leave(); return; }
    this.ch = ch;
    ch.onMsg = (k, d, from) => this.onMsg(k, d, from);
    ch.onPeers = (peers) => this.onPeers(peers);
    if (!fresh) {
      // give presence a moment to arrive, then check the party is real, not full and not already playing
      await sleep(1300);
      if (this.closed) return;
      // (a full party starts by itself, so the game may have begun with us in it while we waited: that's fine)
      if (!this.started) this.check(ch);
    }
    this.onPeers(ch.peers);
    this.mergeIv = setInterval(() => this.tick(), 2000);
  }

  // joining: the party is real, not full and not already playing (else leave it again and say why)
  check(ch) {
    const others = ch.peers.filter((p) => p.id !== myId);
    const why = !others.length ? 'No party with that code.' : others.some((p) => p.st === 'game') ? 'That game has already started.' : [...ch.peers].sort(byJoin).findIndex((p) => p.id === myId) >= this.size ? 'That party is full.' : null;
    if (why) { ch.leave(); this.ch = null; throw new Error(why); }
    const host = [...ch.peers].sort(byJoin)[0];
    this.priv = host.pub === false; // (the host's setting is the party's)
  }

  onPeers(peers) {
    if (this.closed || !this.ch) return;
    const wasHost = this.isHost, oldHost = this.members[0];
    this.members = [...peers].filter((p) => !p.seek).sort(byJoin).slice(0, this.size);
    if (this.isHost && !wasHost && oldHost && oldHost.id !== myId) { this.priv = oldHost.pub === false; this.setPrivate(this.priv); } // took over: keep it as private as it was
    this.advertise();
    this.cb.onChange && this.cb.onChange(this);
    // a full party starts by itself
    if (this.isHost && !this.started && this.members.length >= this.size) this.cb.onFull && this.cb.onFull(this);
  }

  // the host keeps the public list up to date (players / size); private or started parties aren't listed
  async advertise() {
    const want = this.isHost && !this.priv && !this.started && !this.closed;
    if (!want) { if (this.list) { this.list.leave(); this.list = null; } return; }
    const m = { code: this.code, n: this.members.length, size: this.size, open: 1, t: this.meta.t };
    if (!this.list) { this.listing = true; const L = await joinChannel('plist:' + this.mode, m); this.listing = false; if (this.closed || !this.isHost || this.priv || this.started) { L.leave(); return; } this.list = L; }
    else this.list.update(m);
  }

  // a lone public host looks for an older or fuller party to move into
  async tick() {
    if (this.closed || this.started || this.priv || !this.isHost || this.members.length > 1 || !this.list || this.moving) return;
    const better = this.list.peers.filter((p) => p.code && p.code !== this.code && p.open && p.n < p.size && (p.n > 1 || p.t < this.meta.t)).sort((a, b) => b.n - a.n || a.t - b.t)[0];
    if (!better) return;
    this.moving = true;
    clearInterval(this.mergeIv);
    if (this.list) { this.list.leave(); this.list = null; }
    try { await this.enter(better.code, { quick: true }); } catch (e) { if (!this.closed) await this.create(false); }
    this.moving = false;
  }

  setPrivate(on) {
    this.priv = !!on;
    if (this.ch) this.ch.update({ ...this.meta, st: this.started ? 'game' : 'lobby', pub: !this.priv });
    this.advertise();
    this.cb.onChange && this.cb.onChange(this);
  }

  // the game is on: off the public list, and late joiners are told it has started
  markStarted() {
    this.started = true; clearInterval(this.mergeIv);
    if (this.list) { this.list.leave(); this.list = null; }
    if (this.ch) this.ch.update({ ...this.meta, st: 'game', pub: !this.priv });
  }

  onMsg(k, d, from) { if (!this.closed) this.cb.onMsg && this.cb.onMsg(k, d, from); }
  send(k, d) { if (this.ch) this.ch.send(k, d); }

  leave() {
    this.closed = true; clearInterval(this.mergeIv);
    if (this.list) { this.list.leave(); this.list = null; }
    if (this.ch) { try { this.ch.send('bye', {}); } catch (e) {} this.ch.leave(); this.ch = null; }
  }
}
