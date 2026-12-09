import {test} from 'node:test';import assert from 'node:assert/strict';import {Engine,defaults,valid,DT,segment} from './dist/engine.js';
const run=(e,n)=>{for(let i=0;i<n;i++)e.step();return e;};
test('flow conservation and obstacle safety',()=>{const e=new Engine();for(let i=0;i<1800;i++){e.step();assert.equal(e.arrivals,e.departures+e.agents.length);assert.ok(e.agents.every(a=>valid(a.p)));assert.equal(e.metrics().zones.reduce((s,z)=>s+z.occupancy,0),e.agents.length);for(let g=0;g<2;g++)assert.ok(e.gateDepartures[g]<=Math.floor(e.tick*DT*e.config.gateRates[g]+1e-8));}assert.ok(e.departures>0);});
test('seeded reproduction',()=>{assert.deepEqual(run(new Engine(),1000).agents,run(new Engine(),1000).agents);});
test('queue growth under closed gates',()=>{const e=new Engine({...defaults,gateRates:[0,0]});run(e,900);const q=e.queues.flat().length;run(e,900);assert.ok(e.queues.flat().length>q);assert.equal(e.departures,0);});
test('swept obstacle collision',()=>assert.equal(segment({x:20,y:15},{x:36,y:15}),false));
