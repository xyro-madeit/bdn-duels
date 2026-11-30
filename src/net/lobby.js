// Matchmaking over Supabase Realtime (broadcast + presence, no tables).
//
// Quick Match: everyone searching sits in one presence channel ("queue2"). Pairing is a handshake, not a
// guess: a NEWER player sends an invite to the OLDEST free player; that player answers yes (acc) or no.
// Only on a yes do both hop into a private channel (m:<match id>) and wait to see each other there.
// Because pairing rides on direct messages and timeouts, a missed presence update, a stale player who
// closed their tab, or two people joining at the same moment can't leave anyone stuck: an unanswered
// invite just expires and the next free player is tried.
//
// Rooms: a 6-letter code is a channel; the first two people in it play.
//
// findMatch(kind, meta, onStatus, code) -> { promise, cancel }
//   onStatus(text, { waiting }) is called as things change (waiting = people in the queue, you included)
//   promise resolves with { ch, host, opp } once both players are in the match channel.
import { joinChannel, myId } from './net.js';

const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newCode = () => Array.from({ length: 6 }, () => ALPHA[Math.floor(Math.random() * ALPHA.length)]).join('');
const byWait = (a, b) => a.t - b.t || (a.id < b.id ? -1 : 1);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const QUEUE = 'queue2';
const INVITE_TTL = 2500;   // an unanswered invite expires (a ghost never replies)
const LAP = 25000;         // reconnect to the queue every so often so a dead socket can't strand you
const MEET_MS = 9000;      // after a yes, how long to wait for the other player to appear in the match channel

export function findMatch(kind, meta, onStatus, code) {
  let cancelled = false, open = [];
  const cancel = () => { cancelled = true; for (const c of open) c.leave(); open = []; };
  const join = async (name, m) => { const c = await joinChannel(name, m); if (cancelled) { c.leave(); throw new Error('cancelled'); } open.push(c); return c; };
  // the first connection can fail on a flaky network: try a few times before giving up
  const joinRetry = async (name, m) => {
    let err;
    for (let i = 0; i < 3; i++) {
      try { return await join(name, m); } catch (e) { if (cancelled) throw e; err = e; onStatus('Reconnecting to the server…'); await sleep(1200); }
    }
    throw err;
  };
  const drop = (c) => { c.leave(); open = open.filter((x) => x !== c); };

  // wait until the expected opponent shows up in a channel
  const meet = (ch, oppId, ms) => new Promise((res, rej) => {
    const check = (peers) => { const o = peers.find((p) => p.id === oppId); if (o) { clearTimeout(to); ch.onPeers = null; res(o); } };
    const to = setTimeout(() => { ch.onPeers = null; rej(new Error('timeout')); }, ms);
    ch.onPeers = check; check(ch.peers);
  });

  async function room() {
    const t = Date.now();
    onStatus(`Room ${code}: waiting for your opponent…`);
    const ch = await joinRetry('room:' + code, { ...meta, t });
    const opp = await new Promise((res, rej) => {
      ch.onPeers = (peers) => {
        if (peers.length < 2) return;
        const two = [...peers].sort(byWait).slice(0, 2);
        if (!two.some((p) => p.id === myId)) { ch.onPeers = null; rej(new Error('That room is full.')); return; }
        ch.onPeers = null; res(two.find((p) => p.id !== myId));
      };
      ch.onPeers(ch.peers);
    });
    return { ch, host: byWait({ id: myId, t }, opp) < 0, opp };
  }

  async function quick() {
    const t0 = Date.now();
    const cool = new Map(); // id -> time until which we don't invite them again (declined / didn't answer)
    for (;;) {
      onStatus('Searching for an opponent…', { waiting: 1 });
      const q = await joinRetry(QUEUE, { ...meta, t: t0 });
      const found = await new Promise((resolve) => {
        let pending = null, closed = false;
        const finish = (v) => { if (closed) return; closed = true; clearInterval(iv); clearTimeout(lap); q.onMsg = null; q.onPeers = null; resolve(v); };
        const lap = setTimeout(() => finish(null), LAP);
        const me = { id: myId, t: t0 };

        const tick = () => {
          if (closed) return;
          onStatus('Searching for an opponent…', { waiting: Math.max(1, q.peers.length) });
          if (pending) return;
          const now = Date.now();
          // only ever invite someone who has waited longer than you; the longest-waiting player just answers
          const older = q.peers.filter((p) => p.id !== myId && byWait(p, me) < 0 && !(cool.get(p.id) > now)).sort(byWait);
          if (!older.length) return;
          const target = older[0], mid = [myId, target.id].sort().join('-') + '-' + now.toString(36);
          pending = { id: target.id, mid, meta: target };
          onStatus(`Found ${target.name || 'a player'}. Asking to play…`, { waiting: q.peers.length });
          q.send('inv', { to: target.id, mid, m: meta });
          setTimeout(() => { if (pending && pending.mid === mid) { pending = null; cool.set(target.id, Date.now() + 8000); } }, INVITE_TTL);
        };
        const iv = setInterval(tick, 700);
        q.onPeers = tick;

        q.onMsg = (k, d, from) => {
          if (closed || !d || d.to !== myId) return;
          if (k === 'inv') {
            if (pending) { q.send('no', { to: from, mid: d.mid }); return; } // mid-invite ourselves: they'll try again
            q.send('acc', { to: from, mid: d.mid, m: meta });
            finish({ mid: d.mid, opp: { id: from, ...(d.m || {}) } });
          } else if (k === 'acc') {
            if (pending && pending.mid === d.mid && pending.id === from) finish({ mid: d.mid, opp: { id: from, ...pending.meta, ...(d.m || {}) } });
          } else if (k === 'no') {
            if (pending && pending.id === from) { cool.set(from, Date.now() + 3000); pending = null; }
          }
        };
        tick();
      });

      if (cancelled) { drop(q); throw new Error('cancelled'); }
      if (!found) { drop(q); continue; } // lap over: reconnect and keep searching
      const { mid, opp } = found;
      onStatus(`Matched with ${opp.name || 'a player'}. Connecting…`);
      let ch;
      try { ch = await join('m:' + mid, { ...meta, t: t0 }); } catch (e) { drop(q); if (cancelled) throw e; continue; }
      drop(q);
      try { await meet(ch, opp.id, MEET_MS); } catch (e) { drop(ch); if (cancelled) throw e; cool.set(opp.id, Date.now() + 8000); continue; } // they never showed: search again
      return { ch, host: myId < opp.id, opp };
    }
  }

  const promise = kind === 'room' ? room() : quick();
  return { promise, cancel };
}
