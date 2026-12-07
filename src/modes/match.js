// Match rules for offline modes. Owns state (countdown -> live -> roundEnd -> ... -> over),
// scores, spawns and respawns. The game supplies the actors and reacts to events.
export const MODES = {
  range: { id: 'range', name: 'Practice Range', desc: 'Test weapons on dummies.', range: true },
  parkour: { id: 'parkour', name: 'Parkour', desc: '160 obstacle courses. Your progress saves.', range: true, parkour: true },
  duel: { id: 'duel', name: 'Duel 1v1', desc: 'You vs 1 bot.', teams: [1, 1], goal: 5, rounds: true },
  '2v2': { id: '2v2', name: '2v2', desc: 'You + a bot vs 2 bots.', teams: [2, 2], goal: 5, rounds: true },
  '1v1v1': { id: '1v1v1', name: '1v1v1', desc: 'You vs 2 other bots, FFA.', teams: [1, 1, 1], goal: 5, rounds: true, spread: true },
  '3v3': { id: '3v3', name: '3v3', desc: 'Your team vs theirs.', teams: [3, 3], goal: 5, rounds: true },
  online: { id: 'online', name: 'Online 1v1', desc: 'You vs a real opponent.', teams: [1, 1], goal: 5, rounds: true, online: true },
  ffa: { id: 'ffa', name: 'Free-for-All', desc: 'You vs 5 bots. First to 15 eliminations wins.', ffa: 6, goal: 15, respawn: 3 },
};

const COUNTDOWN = 3, ROUND_END = 4;
// seconds between rounds (everyone stands still and can press Esc to change loadout): 5 against a real player, 3 against bots.
// The countdown waits for as long as someone is choosing (ctx.hold).
export const breakFor = (mode) => (mode.online ? 5 : 3);

export class Match {
  // ctx: { map, player, makeBot(team, colorIdx), makeRemote(), respawnActor(actor, spawn), emit(type, data), passive }
  // passive (online guest): round flow comes from the host via applyRoundStart/applyRoundEnd/applyOver.
  constructor(modeId, ctx) {
    this.mode = MODES[modeId];
    this.ctx = ctx;
    this.actors = [ctx.player];
    this.score = {};
    this.round = 0;
    this.time = 0;
    this.winner = null;
    ctx.player.team = 0;
    if (this.mode.online) {
      this.actors.push(ctx.makeRemote());
      this.score = { 0: 0, 1: 0 };
    } else if (this.mode.teams) {
      this.mode.teams.forEach((n, t) => { for (let i = t === 0 ? 1 : 0; i < n; i++) this.actors.push(ctx.makeBot(t, t)); this.score[t] = 0; });
    } else if (this.mode.ffa) {
      for (let i = 1; i < this.mode.ffa; i++) this.actors.push(ctx.makeBot(i, i));
      for (const a of this.actors) a.kills = 0;
    }
    this.state = this.mode.range ? 'live' : 'idle'; // call startRound() once the game holds a reference
  }

  get live() { return this.state === 'live'; }
  get frozen() { return this.state === 'countdown' || this.state === 'idle'; }
  // between rounds (the round-end banner, then the break): the only time Esc opens the loadout
  get between() { return !!this.mode.rounds && ((this.state === 'roundEnd' && this.winner === null) || (this.state === 'countdown' && this.round > 1)); }
  enemiesOf(a) { return this.actors.filter((b) => b !== a && b.alive && (this.mode.ffa || b.team !== a.team)); }
  alliesOf(a) { return this.actors.filter((b) => b !== a && b.alive && !this.mode.ffa && b.team === a.team); }

  spawnsFor(team, i) {
    const S = this.ctx.map.teamSpawns;
    const side = S[team % 2];
    return side[i % side.length];
  }

  // k spawn points as far apart as possible (for 3-way fights), starting from a random one each round
  spreadSpawns(k) {
    const all = this.ctx.map.ffaSpawns, out = [all[Math.floor(Math.random() * all.length)]];
    while (out.length < k) {
      let best = null, bd = -1;
      for (const s of all) { if (out.includes(s)) continue; const d = Math.min(...out.map((o) => Math.hypot(o.x - s.x, o.z - s.z))); if (d > bd) { bd = d; best = s; } }
      out.push(best);
    }
    return out;
  }

  startRound() {
    this.round++;
    const counts = {};
    const spread = this.mode.spread ? this.spreadSpawns(this.mode.teams.length) : null;
    for (const a of this.actors) {
      const t = this.mode.ffa ? 0 : a.team;
      const i = counts[t] = (counts[t] || 0) + 1;
      const sp = spread ? spread[a.team] : this.mode.ffa ? this.ctx.map.ffaSpawns[this.actors.indexOf(a) % this.ctx.map.ffaSpawns.length] : this.spawnsFor(a.side ?? a.team, i - 1);
      this.ctx.respawnActor(a, sp);
    }
    this.state = 'countdown';
    this.timer = this.round > 1 && this.mode.rounds ? breakFor(this.mode) : COUNTDOWN;
    this.ctx.emit('roundStart', { round: this.round });
  }

  update(dt) {
    this.time += dt;
    if (this.state === 'countdown') {
      if (this.round > 1 && this.ctx.hold && this.ctx.hold()) return; // a player is picking a loadout: wait
      const before = Math.ceil(this.timer);
      this.timer -= dt;
      if (Math.ceil(this.timer) !== before && this.timer > 0) this.ctx.emit('tick', { n: Math.ceil(this.timer) });
      if (this.timer <= 0) { this.state = 'live'; this.ctx.emit('go', {}); }
    } else if (this.state === 'roundEnd') {
      this.timer -= dt;
      if (this.timer <= 0 && !this.ctx.passive) { if (this.winner !== null) { this.state = 'over'; this.ctx.emit('matchOver', { winner: this.winner }); } else this.startRound(); }
    } else if (this.state === 'live' && this.mode.respawn) {
      for (const a of this.actors) if (!a.alive) {
        a.respawnT = (a.respawnT ?? this.mode.respawn) - dt;
        if (a.respawnT <= 0) { a.respawnT = undefined; this.ctx.respawnActor(a, this.farthestSpawn(a)); }
      }
    }
  }

  farthestSpawn(a) {
    let best = null, bd = -1;
    for (const s of this.ctx.map.ffaSpawns) {
      let md = 1e9;
      for (const e of this.enemiesOf(a)) md = Math.min(md, Math.hypot(e.pos.x - s.x, e.pos.z - s.z));
      if (md > bd) { bd = md; best = s; }
    }
    return best;
  }

  onKill(victim, killer) {
    if (this.mode.range || this.state !== 'live') return;
    if (killer && killer !== victim) killer.kills = (killer.kills || 0) + 1;
    if (this.ctx.passive) return;
    if (this.mode.ffa) {
      if (killer && killer.kills >= this.mode.goal) this.endRound(killer.team, victim, killer, true);
      return;
    }
    // rounds: a team with nobody standing loses the round
    const aliveTeams = new Set(this.actors.filter((a) => a.alive).map((a) => a.team));
    if (aliveTeams.size <= 1) this.endRound(aliveTeams.size ? [...aliveTeams][0] : -1, victim, killer);
  }

  endRound(team, victim, killer, final = false) {
    if (team >= 0 && !this.mode.ffa) this.score[team]++;
    if (final || (team >= 0 && this.score[team] >= this.mode.goal)) this.winner = team;
    this.state = 'roundEnd';
    this.timer = ROUND_END;
    this.ctx.emit('roundEnd', { team, victim, killer, final: this.winner !== null });
  }

  // online guest: mirror the host's decisions
  applyRoundStart(round, score) { this.score = score; this.round = round - 1; this.winner = null; this.startRound(); }
  applyRoundEnd(team, score, final) {
    this.score = score; if (final) this.winner = team;
    this.state = 'roundEnd'; this.timer = 4;
    this.ctx.emit('roundEnd', { team, final });
  }
  applyOver(team) { this.winner = team; this.state = 'over'; this.ctx.emit('matchOver', { winner: team }); }
}
