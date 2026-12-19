'use strict';
/* Soul race: the notes that pop up while the race plays. Pure functions, no drawing, no page globals (tested in node:
   node tests/soulrace.test.js [metadata.json]).

   RULE FOR THIS FILE: a note is only made from something the match record actually holds. What the record holds here:
     - who killed whom and when (deaths: t, victim, killer)         -> first blood, double/triple/quad/mega kills, sprees,
                                                                       ended sprees, a leader falling, team wipes
     - net worth per player over time (second by second when the replay's board data is there, otherwise only every
       3 minutes and filled in between)                               -> soul leader changes, team lead flips, 10k/20k/... milestones
     - alive or dead per second                                       -> team wipes
     - structures, Mid-Boss, Idol and Rift times (extra events the page passes in, already named) -> objective notes
   What it does NOT hold, so no note is made for it: which kill or pickup gave how many souls, urn pickup times (only a delivery
   is recorded, and only when the replay has the idol family), treasure chests, item sells. "Double kill" is this file's own rule
   (two enemy-hero kills by one player, each within 12 s of their last, no own death between); the game itself does not record one. */
(function (root) {
  var CHAIN_S = 12;                       // a kill within 12 s of the same player's previous kill continues the chain
  var MULTI = { 2: 'Double kill', 3: 'Triple kill', 4: 'Quad kill', 5: 'Mega kill' };
  var SPREES = [4, 7, 10];                // kills without dying that get a note
  var MILESTONES = [10000, 20000, 30000, 40000, 50000, 60000];
  var HOLD_S = 12, MARGIN_P = 150, MARGIN_T = 600, FROM_S = 150;

  function fmtN(n) { return Math.round(n).toLocaleString('en'); }

  /* o: { players:[{slot,team,name}], deaths:[{t,victim,killer}], net:(slot,t)=>souls, alive:(slot,t)=>bool, dur, teamName:[a,b], extra:[{t,kind,tag,text,team,slot}] }
     returns [{t, kind, tag, text, slot (a player's row to attach to, or null), team (0|1|null), pri (1 small .. 3 big)}] sorted by time */
  function buildNotes(o) {
    var P = o.players, by = {}, out = [], TN = o.teamName || ['Amber', 'Sapphire'];
    P.forEach(function (p) { by[p.slot] = p; });
    var nm = function (s) { return by[s] ? (by[s].name || ('Player ' + s)) : 'Someone'; };
    function add(t, kind, tag, text, slot, team, pri) { out.push({ t: t, kind: kind, tag: tag, text: text, slot: slot == null ? null : slot, team: team == null ? null : team, pri: pri || 1 }); }

    /* ---- kills: enemy heroes only, time order ---- */
    var deaths = (o.deaths || []).slice().sort(function (a, b) { return a.t - b.t; });
    var chain = {}, spree = {}, first = true, lastOwnDeath = {};
    deaths.forEach(function (d) {
      var v = by[d.victim], k = by[d.killer];
      if (v) { // the victim's own chain and spree end here (also when a creep or boss killed them)
        var vs = spree[d.victim] || 0;
        delete chain[d.victim]; spree[d.victim] = 0; lastOwnDeath[d.victim] = d.t;
        if (k && k.team !== v.team) {
          if (vs >= SPREES[0]) add(d.t, 'shutdown', 'Spree ended', nm(d.killer) + ' ended ' + nm(d.victim) + "'s " + vs + '-kill spree', d.killer, k.team, 2);
          // the player who was leading the race goes down
          if (o.net) { var ld = leaderAt(P, o.net, d.t - 1); if (ld === d.victim && o.net(d.victim, d.t - 1) - secondBest(P, o.net, d.t - 1, d.victim) > 600) add(d.t, 'leaderdown', 'Leader down', nm(d.victim) + ' was leading the race and got killed by ' + nm(d.killer), d.victim, v.team, 2); }
        }
      }
      if (!k || !v || k.team === v.team) return;       // creeps, bosses, own deaths and denies are not kills here
      if (first) { first = false; add(d.t, 'kill', 'First blood', nm(d.killer) + ' draws first blood on ' + nm(d.victim), d.killer, k.team, 3); }
      var c = chain[d.killer];
      c = c && d.t - c.t <= CHAIN_S ? { t: d.t, n: c.n + 1 } : { t: d.t, n: 1 };
      chain[d.killer] = c;
      if (c.n >= 2) add(d.t, 'multi', MULTI[Math.min(c.n, 5)], nm(d.killer) + ' with a ' + MULTI[Math.min(c.n, 5)].toLowerCase() + (c.n > 5 ? ' (' + c.n + ' in a row)' : ''), d.killer, k.team, c.n >= 3 ? 3 : 2);
      spree[d.killer] = (spree[d.killer] || 0) + 1;
      if (SPREES.indexOf(spree[d.killer]) >= 0) add(d.t, 'spree', 'Spree', nm(d.killer) + ' has ' + spree[d.killer] + ' kills without dying', d.killer, k.team, 2);
    });

    /* ---- team wipes: every player on a team dead in the same second ---- */
    if (o.alive) [0, 1].forEach(function (tm) {
      var mem = P.filter(function (p) { return p.team === tm; }); if (mem.length < 2) return;
      var wiped = false;
      for (var t = 1; t <= o.dur; t++) {
        var all = mem.every(function (p) { return !o.alive(p.slot, t); });
        if (all && !wiped) add(t, 'wipe', 'Team wipe', TN[tm] + ' is wiped out, all ' + mem.length + ' down at once', null, 1 - tm, 3);
        wiped = all;
      }
    });

    /* ---- souls: who leads, which team leads, who passes 10k, 20k ... ---- */
    if (o.net) {
      var holder = null, chal = null, chalFrom = 0, tHolder = null, tChal = null, tFrom = 0, hit = {};
      for (var t2 = 0; t2 <= o.dur; t2 += 2) {
        var ranked = P.slice().sort(function (a, b) { return o.net(b.slot, t2) - o.net(a.slot, t2); });
        if (t2 >= FROM_S) {
          var top = ranked[0].slot;
          if (holder == null) holder = top;
          else if (top !== holder && o.net(top, t2) - o.net(holder, t2) > MARGIN_P) {
            if (chal !== top) { chal = top; chalFrom = t2; }
            if (t2 - chalFrom >= HOLD_S) { add(chalFrom + HOLD_S, 'lead', 'New leader', nm(top) + ' takes the soul lead from ' + nm(holder), top, by[top].team, 2); holder = top; chal = null; }
          } else chal = null;
          var s0 = 0, s1 = 0; P.forEach(function (p) { (p.team === 0 ? (s0 += o.net(p.slot, t2)) : (s1 += o.net(p.slot, t2))); });
          var tl = s0 - s1 > MARGIN_T ? 0 : s1 - s0 > MARGIN_T ? 1 : null;
          if (tl != null) {
            if (tHolder == null) tHolder = tl;
            else if (tl !== tHolder) {
              if (tChal !== tl) { tChal = tl; tFrom = t2; }
              if (t2 - tFrom >= HOLD_S) { add(tFrom + HOLD_S, 'teamlead', 'Team lead', TN[tl] + ' pulls ahead in souls, +' + fmtN(Math.abs(s0 - s1)), null, tl, 2); tHolder = tl; tChal = null; }
            } else tChal = null;
          }
        }
        MILESTONES.forEach(function (m) { if (!hit[m] && o.net(ranked[0].slot, t2) >= m) { hit[m] = 1; add(t2, 'milestone', fmtN(m) + ' souls', nm(ranked[0].slot) + ' is first to ' + fmtN(m) + ' souls', ranked[0].slot, ranked[0].team, 1); } });
      }
    }

    /* ---- events the page already has names for: structures, Mid-Boss, Idol (urn), Rifts ---- */
    (o.extra || []).forEach(function (e) { add(e.t, e.kind, e.tag, e.text, e.slot, e.team, e.pri || 2); });

    out.sort(function (a, b) { return a.t - b.t || b.pri - a.pri; });
    return out;
  }

  function leaderAt(P, net, t) { var b = null, bv = -1; P.forEach(function (p) { var v = net(p.slot, t); if (v > bv) { bv = v; b = p.slot; } }); return b; }
  function secondBest(P, net, t, skip) { var bv = 0; P.forEach(function (p) { if (p.slot !== skip) bv = Math.max(bv, net(p.slot, t)); }); return bv; }

  /* the order for the race at time t: slots, richest first */
  function order(P, net, t) { return P.slice().sort(function (a, b) { return net(b.slot, t) - net(a.slot, t) || a.slot - b.slot; }).map(function (p) { return p.slot; }); }

  var api = { buildNotes: buildNotes, order: order, leaderAt: leaderAt };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SOULRACE = api;
})(typeof self !== 'undefined' ? self : this);
