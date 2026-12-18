'use strict';
const assert=require('assert');const X=require('../design/tracker/sources.js');
// souls: known ids go to their group, unknown ids to other, total is the sum
const s=X.soulsBySource([{s:1,gold:100},{s:2,gold:200},{s:3,gold:50},{s:4,gold:10},{s:5,gold:5},{s:6,gold:7},{s:7,gold:3},{s:12,gold:25},{s:99,gold:5}]);
assert.deepStrictEqual([s.hero,s.lane,s.camp,s.boss,s.treasure,s.assist,s.deny,s.other,s.total],[100,200,50,10,5,7,3,30,405]);
assert.strictEqual(X.soulsBySource(null).total,0);
// damage: items are shown on their own and not added to the hero total
const d=X.damageBySource({Weapons:10,Melee:5,Abilities:20,Other:1},7,{creep_damage:3,neutral_damage:2,boss_damage:1});
assert.strictEqual(d.heroes,36);assert.strictEqual(d.items,7);assert.strictEqual(d.troopers,3);
// real match, if the metadata file is given: node tests/sources.test.js path/to/metadata.json
if(process.argv[2]){const i=require(require('path').resolve(process.argv[2])).match_info;
 i.players.forEach(p=>{const l=p.stats[p.stats.length-1],o=X.soulsBySource(l.gold_sources.map(g=>({s:g.source,gold:g.gold||0})));
  assert.strictEqual(o.total,l.gold_sources.reduce((a,g)=>a+(g.gold||0),0));assert.strictEqual(o.lane,l.gold_lane_creep)});console.log('match ok')}
console.log('sources ok');
// net worth ramps from 0 at time 0 to the first sample (180 s), instead of holding the first sample flat
{const n=X.netSeries([{time_stamp_s:180,net_worth:1800},{time_stamp_s:360,net_worth:4000}],360,90);
 assert.deepStrictEqual(n,[0,900,1800,2900,4000].slice(0,1).concat([900,1800,2900,4000]));
 assert.strictEqual(X.netSeries([],20,10).length,3);assert.strictEqual(X.netSeries(null,10,10)[0],0);}
console.log('net ok');
