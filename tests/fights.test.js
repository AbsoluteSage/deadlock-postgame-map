'use strict';
const assert=require('assert');require('../design/tracker/families.js');
const PSQ=globalThis.PSQ||(typeof window!=='undefined'&&window.PSQ);
assert(PSQ&&PSQ.fightsFrom,'PSQ.fightsFrom not found');
const slots={1:{team:0},2:{team:0},3:{team:1},4:{team:1}};
const d=(t,killer,victim)=>({t,killer,victim,assists:[]});
const f=(deaths,dmg)=>PSQ.fightsFrom(deaths,dmg||[],slots,()=>0,()=>0)[0];
// 2 kills each and no damage data: a tie has no winner (it used to go to team 1)
assert.strictEqual(f([d(10,1,3),d(12,3,1),d(14,2,4),d(16,4,2)]).winner,null);
// tied kills, damage decides
assert.strictEqual(f([d(10,1,3),d(12,3,1)],[{slot:1,t:10,dealt:500},{slot:3,t:10,dealt:100}]).winner,0);
// more kills wins
assert.strictEqual(f([d(10,3,1),d(12,4,2),d(14,1,3)]).winner,1);
console.log('fights ok');
