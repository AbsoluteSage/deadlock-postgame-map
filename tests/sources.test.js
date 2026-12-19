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
// distance buckets: sorted by distance, Infinite last, other names ignored, direction picked
{const nm=[{id:1,name:'Outgoing Bullet Dist##20'},{id:2,name:'Outgoing Bullet Dist##10'},{id:3,name:'Outgoing Ability Dist##10'},{id:4,name:'Outgoing Bullet Dist##Infinite'},{id:5,name:'Incoming Bullet Dist##10'},{id:6,name:'Parry Success'}];
 const b=X.distBuckets(nm,[{id:1,value:5},{id:2,value:7},{id:3,value:2},{id:4,value:1},{id:5,value:99},{id:6,value:3}]);
 assert.deepStrictEqual(b.map(x=>[x.b,x.bullet,x.ability]),[['10',7,2],['20',5,0],['Infinite',1,0]]);
 assert.strictEqual(X.distBuckets(nm,[{id:5,value:99}],'Incoming')[0].bullet,99);assert.deepStrictEqual(X.distBuckets(null,null),[]);}
// crowd control: overlapping windows count once, friendly fire and unknown modifiers are ignored, given and taken mirror each other
{const team=s=>({1:0,2:1,3:0}[s]),cc={7:'L',8:'SK'};
 const r=X.ccTotals([{t:10,slot:2,caster:1,modifier:7,change:1,dur_ms:4000},{t:12,slot:2,caster:1,modifier:7,change:1,dur_ms:4000},{t:30,slot:2,caster:1,modifier:8,change:1,dur_ms:2000},
  {t:40,slot:3,caster:1,modifier:7,change:1,dur_ms:9000},{t:50,slot:2,caster:1,modifier:99,change:1,dur_ms:9000},{t:60,slot:2,caster:1,modifier:7,change:2,dur_ms:4000}],cc,team);
 assert.strictEqual(r.given[1].L,6);assert.strictEqual(r.given[1].S,2);assert.strictEqual(r.given[1].K,2);assert.strictEqual(r.given[1].all,8);assert.strictEqual(r.taken[2].all,8);assert.strictEqual(r.taken[3],undefined);}
console.log('sources ok');
// net worth ramps from 0 at time 0 to the first sample (180 s), instead of holding the first sample flat
{const n=X.netSeries([{time_stamp_s:180,net_worth:1800},{time_stamp_s:360,net_worth:4000}],360,90);
 assert.deepStrictEqual(n,[0,900,1800,2900,4000].slice(0,1).concat([900,1800,2900,4000]));
 assert.strictEqual(X.netSeries([],20,10).length,3);assert.strictEqual(X.netSeries(null,10,10)[0],0);}
console.log('net ok');
