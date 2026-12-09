import { describe,expect,it } from "vitest";
import { Engine,defaults } from "../../../simulation/src/engine";
import { venueSchema } from "../venue";
import { runScenario,rankScenarios,specsFor,DEFAULT_WEIGHTS } from "./scenario";

const geometry={width:28,height:16,obstacles:[{x:10,y:0,w:2,h:7}],entrances:[{id:"entry",point:{x:2,y:8},rate:2}],exits:[{id:"slow",point:{x:25,y:3},rate:.15,capacity:3},{id:"fast",point:{x:25,y:13},rate:1.5,capacity:10}]};
const venue=venueSchema.parse({schemaVersion:1,widthMeters:28,heightMeters:16,connections:[],zones:[
 {id:"slow",name:"Slow exit",kind:"exit",capacity:3,position:{x:23,y:1},widthMeters:4,heightMeters:4},
 {id:"fast",name:"Fast exit",kind:"exit",capacity:10,position:{x:23,y:11},widthMeters:4,heightMeters:4},
 {id:"walk",name:"Downstream walkway",kind:"walkway",capacity:8,position:{x:14,y:0},widthMeters:8,heightMeters:16}
]});
function setup(){const e=new Engine({...defaults,maxCrowd:70},geometry);for(let i=0;i<400;i++)e.step();return e;}
describe("Scenario Lab",()=>{
 it("restores the exact checkpoint, preserves current routes and queues, and does not alias source state",()=>{
  const e=setup(),cp=e.checkpoint(),a=Engine.fromCheckpoint(cp),b=Engine.fromCheckpoint(cp);
  expect(a.checkpoint()).toEqual(cp);expect(b.checkpoint()).toEqual(cp);
  a.setPolicy("least-delay");expect(a.agents).toEqual(cp.agents);expect(a.queues).toEqual(cp.queues);
  a.agents[0].p.x+=.01;expect(b.checkpoint()).toEqual(cp);expect(e.checkpoint()).toEqual(cp);
  for(let i=0;i<400;i++){e.step();b.step();}expect(e.checkpoint()).toEqual(b.checkpoint());
 });
 it("shares offered demand and RNG state despite different policy and admissions",()=>{
  const cp=setup().checkpoint(),all=specsFor(cp.policy).map(s=>{
   const e=Engine.fromCheckpoint(cp);e.setPolicy(s.policy);for(let i=0;i<1200;i++)e.step();return e.checkpoint();
  });
  expect(new Set(all.map(c=>c.offered)).size).toBe(1);expect(new Set(all.map(c=>c.rng)).size).toBe(1);
  for(const c of all)expect(c.arrivals).toBe(c.departures+c.agents.length);
  expect(all[0].gateDepartures).not.toEqual(all[1].gateDepartures);
 });
 it("produces reproducible metrics, independent futures, downstream transfer and ordered scores",()=>{
  const e=setup(),cp=e.checkpoint(),specs=specsFor(cp.policy);
  const results=specs.map(spec=>runScenario({checkpoint:cp,venue,horizonSeconds:120,spec}));
  expect(runScenario({checkpoint:cp,venue,horizonSeconds:120,spec:specs[0]})).toEqual(results[0]);
  expect(e.checkpoint()).toEqual(cp);expect(new Set(results.map(r=>r.offered)).size).toBe(1);
  for(const r of results){
   expect(r.frames[0].positions).toEqual(cp.agents.map(a=>a.p));
   const last=r.frames[r.frames.length-1];expect(last.seconds).toBe(120);expect(r.offered).toBe(r.admitted+r.rejected);
   expect(last.occupancy).toBe(cp.agents.length+r.admitted-r.departed);expect(r.peakOccupancy).toBeGreaterThanOrEqual(last.occupancy);
   expect(r.queuePersonMinutes).toBeGreaterThanOrEqual(0);
   expect(r.clearanceSeconds===null?r.clearanceRemaining>0:r.clearanceRemaining===0).toBe(true);
   expect(r.zones.every(z=>z.excessPersonMinutes>=0)).toBe(true);
  }
  const ranked=rankScenarios(results,DEFAULT_WEIGHTS);
  expect(ranked).toHaveLength(3);expect(ranked.every(r=>r.score>=0&&r.score<=1+1e-9)).toBe(true);
  expect(ranked[0].score).toBeLessThanOrEqual(ranked[1].score);expect(ranked[1].score).toBeLessThanOrEqual(ranked[2].score);
  expect(ranked.find(r=>r.result.spec.baseline)?.costs.transfer).toBe(0);
 });
 it("drains without new offered arrivals or random draws",()=>{
  const e=setup(),cp=e.checkpoint();for(let i=0;i<300;i++)e.step(false);const after=e.checkpoint();
  expect(after.offered).toBe(cp.offered);expect(after.arrivals).toBe(cp.arrivals);expect(after.rng).toBe(cp.rng);
 });
 it("prefers baseline on a tie and rejects invalid horizons",()=>{
  const cp=setup().checkpoint(),spec=specsFor(cp.policy)[0];
  const r=runScenario({checkpoint:cp,venue,horizonSeconds:10,spec});
  const other={...r,spec:{id:"other",policy:"least-delay" as const,baseline:false}};
  expect(rankScenarios([other,r],DEFAULT_WEIGHTS)[0].result.spec.id).toBe("baseline");
  expect(()=>runScenario({checkpoint:cp,venue,horizonSeconds:0,spec})).toThrow(/Horizon/);
 });
});
