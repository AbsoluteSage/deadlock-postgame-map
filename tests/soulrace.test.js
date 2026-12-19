'use strict';
const assert = require('assert');
const R = require('../design/tracker/soulrace.js');
// Four players, two teams. Slot 1 kills slot 3 at 100 and slot 4 at 105 (double kill), is first blood, then dies at 300 to a creep.
const P = [{ slot: 1, team: 0, name: 'A' }, { slot: 2, team: 0, name: 'B' }, { slot: 3, team: 1, name: 'C' }, { slot: 4, team: 1, name: 'D' }];
const net = (s, t) => ({ 1: 100 + t * 20, 2: 100 + t * 5, 3: 100 + t * 4, 4: 100 + t * 4 })[s];
const deaths = [{ t: 100, victim: 3, killer: 1 }, { t: 105, victim: 4, killer: 1 }, { t: 300, victim: 1, killer: 0 }, { t: 500, victim: 2, killer: 3 }];
const alive = (s, t) => !(t >= 100 && t < 140 && (s === 3 || s === 4));
const n = R.buildNotes({ players: P, deaths, net, alive, dur: 600, teamName: ['Amber', 'Sapphire'] });
const has = (kind, f) => n.filter(x => x.kind === kind && (!f || f(x)));
assert.strictEqual(has('kill').length, 1, 'one first blood');
assert.strictEqual(has('kill')[0].slot, 1);
assert.strictEqual(has('multi').length, 1, 'one double kill');
assert.strictEqual(has('multi')[0].tag, 'Double kill');
assert.strictEqual(has('wipe').length, 1, 'team 1 wiped at 100-139');
assert.strictEqual(has('wipe')[0].team, 0, 'wipe is credited to the other team');
assert.strictEqual(has('spree').length, 0, 'two kills is not a spree');
assert.ok(has('milestone').some(x => x.tag === '10,000 souls'), 'a milestone note');
// a creep kill never makes a kill note
assert.ok(!n.some(x => x.t === 300 && x.kind === 'kill'));
// a chain is broken by a gap over 12 s
const n2 = R.buildNotes({ players: P, deaths: [{ t: 100, victim: 3, killer: 1 }, { t: 130, victim: 4, killer: 1 }], net, alive: null, dur: 200 });
assert.strictEqual(n2.filter(x => x.kind === 'multi').length, 0);
// sorted by time, order() richest first
assert.ok(n.every((x, i) => !i || n[i - 1].t <= x.t));
assert.deepStrictEqual(R.order(P, net, 100), [1, 2, 3, 4]);
// extra events from the page are passed through unchanged
const n3 = R.buildNotes({ players: P, deaths: [], net, dur: 100, extra: [{ t: 50, kind: 'obj', tag: 'Structure', text: 'x', team: 0 }] });
assert.ok(n3.some(x => x.kind === 'obj' && x.text === 'x'));
console.log('soulrace ok');

// real match, if the metadata file is given: node tests/soulrace.test.js path/to/metadata.json
if (process.argv[2]) {
  const X = require('../design/tracker/sources.js');
  const i = require(require('path').resolve(process.argv[2])); const mi = i.match_info || i;
  const players = mi.players.map(p => ({ slot: p.player_slot, team: p.team, name: 'p' + p.player_slot }));
  const series = {}; mi.players.forEach(p => { series[p.player_slot] = X.netSeries(p.stats, mi.duration_s, 10); });
  const nt = (s, t) => series[s][Math.min(Math.floor(t / 10), series[s].length - 1)];
  const dl = []; mi.players.forEach(p => (p.death_details || []).forEach(d => dl.push({ t: d.game_time_s, victim: p.player_slot, killer: d.killer_player_slot || 0 })));
  const notes = R.buildNotes({ players, deaths: dl, net: nt, dur: mi.duration_s });
  const kinds = {}; notes.forEach(x => kinds[x.kind] = (kinds[x.kind] || 0) + 1);
  console.log('match notes', notes.length, kinds);
  assert.ok(notes.length > 5);
}
