import {test} from 'node:test';import assert from 'node:assert/strict';import {Engine,defaults,valid,DT,segment} from './dist/engine.js';
const run=(e,n)=>{for(let i=0;i<n;i++)e.step();return e;};
test('flow conservation and obstacle safety',()=>{const e=new Engine();for(let i=0;i<1800;i++){e.step();assert.equal(e.arrivals,e.departures+e.agents.length);assert.ok(e.agents.every(a=>valid(a.p)));assert.equal(e.metrics().zones.reduce((s,z)=>s+z.occupancy,0),e.agents.length);for(let g=0;g<2;g++)assert.ok(e.gateDepartures[g]<=Math.floor(e.tick*DT*e.config.gateRates[g]+1e-8));}assert.ok(e.departures>0);});
test('seeded reproduction',()=>{assert.deepEqual(run(new Engine(),1000).agents,run(new Engine(),1000).agents);});
test('queue growth under closed gates',()=>{const e=new Engine({...defaults,gateRates:[0,0]});run(e,900);const q=e.queues.flat().length;run(e,900);assert.ok(e.queues.flat().length>q);assert.equal(e.departures,0);});
test('swept obstacle collision',()=>assert.equal(segment({x:20,y:15},{x:36,y:15}),false));

const custom = {width:20,height:12,obstacles:[{x:9,y:0,w:2,h:7}],entrances:[{id:'entry',point:{x:2,y:2},rate:1}],exits:[{id:'exit',point:{x:18,y:2},rate:1}]};
test('saved venue geometry routes around walls and preserves population',()=>{
 const e=new Engine({...defaults,maxCrowd:40},custom);
 for(let i=0;i<1000;i++){
  e.step();assert.equal(e.arrivals,e.departures+e.agents.length);
  assert.ok(e.agents.every(a=>a.p.x>=.24&&a.p.x<=19.76&&a.p.y>=.24&&a.p.y<=11.76&&Math.hypot(Math.max(9-a.p.x,0,a.p.x-11),Math.max(-a.p.y,0,a.p.y-7))>=.24-1e-9));
 }
 assert.ok(e.arrivals>0);assert.ok(e.departures>0);assert.equal(e.queues.length,1);
});
test('rejects a disconnected saved venue',()=>{
 assert.throws(()=>new Engine(defaults,{...custom,obstacles:[{x:9,y:0,w:2,h:12}]}),/no navigable route/);
});
test('custom venue deterministic replay and zero-rate exit',()=>{
 const closed={...custom,exits:[{...custom.exits[0],rate:0}]};
 const a=run(new Engine({...defaults,maxCrowd:40},closed),800);
 const b=run(new Engine({...defaults,maxCrowd:40},closed),800);
 assert.deepEqual(a.agents,b.agents);assert.equal(a.departures,0);assert.ok(a.queues[0].length>0);
});
