import { Engine, DT, type EngineCheckpoint, type RoutePolicy } from "../../../simulation/src/engine";
import type { Venue } from "../venue";

export const SCENARIO_POLICIES = ["uniform","capacity-weighted","least-delay"] as const;
export const POLICY_NAMES: Record<RoutePolicy,string> = {
  uniform: "Uniform allocation", "capacity-weighted": "Capacity weighted", "least-delay": "Capacity + estimated delay",
};
export type ScenarioSpec = { id: string; policy: RoutePolicy; baseline: boolean };
export type ScenarioFrame = { seconds: number; positions: { x: number; y: number }[]; occupancy: number; queued: number; departed: number };
export type ZoneExposure = { id: string; name: string; capacity: number; peak: number; personMinutes: number; excessPersonMinutes: number };
export type ScenarioResult = {
  spec: ScenarioSpec; horizonSeconds: number; peakOccupancy: number; queuePersonMinutes: number;
  clearanceSeconds: number | null; clearanceRemaining: number; throughputPerMinute: number;
  offered: number; admitted: number; rejected: number; departed: number;
  zones: ZoneExposure[]; frames: ScenarioFrame[];
};
export type ScenarioCapture = { id:string; runId:string; checkpoint:EngineCheckpoint };
export type ComparisonInput = { checkpoint: EngineCheckpoint; venue: Venue; horizonSeconds: number; spec: ScenarioSpec };
export const CLEARANCE_LIMIT = 300;
export const METRIC_KEYS = ["peakOccupancy","queuePersonMinutes","clearance","throughput","transfer","rejected"] as const;
export type MetricKey = typeof METRIC_KEYS[number];
export type ObjectiveWeights = Record<MetricKey,number>;
export const DEFAULT_WEIGHTS: ObjectiveWeights = {peakOccupancy:1,queuePersonMinutes:3,clearance:2,throughput:2,transfer:3,rejected:3};
export function specsFor(policy: RoutePolicy): ScenarioSpec[] {
  return [{id:"baseline",policy,baseline:true},...SCENARIO_POLICIES.filter(p=>p!==policy).map(p=>({id:p,policy:p,baseline:false}))];
}
export function runScenario({checkpoint,venue,horizonSeconds,spec}: ComparisonInput): ScenarioResult {
  if (!Number.isInteger(horizonSeconds)||horizonSeconds<10||horizonSeconds>300) throw Error("Horizon must be 10–300 seconds.");
  const e = Engine.fromCheckpoint(checkpoint);
  e.setPolicy(spec.policy);
  const start = e.tick, initialDepartures=e.departures, initialArrivals=e.arrivals, initialOffered=e.offered;
  const frames: ScenarioFrame[]=[];
  const downstream = venue.zones.filter(z=>["exit","walkway","assembly","amenity"].includes(z.kind));
  const zones:ZoneExposure[]=downstream.map(z=>({id:z.id,name:z.name,capacity:z.capacity,peak:0,personMinutes:0,excessPersonMinutes:0}));
  let peakOccupancy=e.agents.length, queuePersonMinutes=0;
  const queued = () => e.queues.reduce((n,q)=>n+q.length,0);
  function frame() {
    frames.push({seconds:(e.tick-start)*DT,positions:e.agents.map(a=>({...a.p})),occupancy:e.agents.length,queued:queued(),departed:e.departures-initialDepartures});
  }
  function observeZones(seconds:number) {
    downstream.forEach((z,i)=>{
      const count=e.agents.filter(a=>a.p.x>=z.position.x&&a.p.x<z.position.x+z.widthMeters&&a.p.y>=z.position.y&&a.p.y<z.position.y+z.heightMeters).length;
      const m=zones[i];m.peak=Math.max(m.peak,count);m.personMinutes+=count*seconds/60;
      if(z.capacity>0)m.excessPersonMinutes+=Math.max(0,count-z.capacity)*seconds/60;
    });
  }
  observeZones(0);frame();
  const steps=Math.round(horizonSeconds/DT);
  for(let i=1;i<=steps;i++){
    e.step();peakOccupancy=Math.max(peakOccupancy,e.agents.length);queuePersonMinutes+=queued()*DT/60;
    if(i%10===0)observeZones(1);
    if(i%20===0||i===steps)frame();
  }
  const offered=e.offered-initialOffered,admitted=e.arrivals-initialArrivals,departed=e.departures-initialDepartures;
  // Counterfactual clearance at horizon end: stop new arrivals, drain using the same gate service.
  const drain=Engine.fromCheckpoint(e.checkpoint());
  let clearanceTicks=0;
  while(drain.agents.length&&clearanceTicks<Math.round(CLEARANCE_LIMIT/DT)){drain.step(false);clearanceTicks++;}
  return {spec,horizonSeconds,peakOccupancy,queuePersonMinutes,
    clearanceSeconds:drain.agents.length?null:clearanceTicks*DT,clearanceRemaining:drain.agents.length,
    throughputPerMinute:departed*60/horizonSeconds,offered,admitted,rejected:offered-admitted,departed,zones,frames};
}
export function transferFor(result:ScenarioResult,baseline:ScenarioResult) {
  return result.zones.map(z=>{
    const b=baseline.zones.find(x=>x.id===z.id);
    return {id:z.id,name:z.name,peakDelta:z.peak-(b?.peak??0),exposureDelta:z.personMinutes-(b?.personMinutes??0),
      excessDelta:z.excessPersonMinutes-(b?.excessPersonMinutes??0)};
  });
}
export function rankScenarios(results:ScenarioResult[],weights:ObjectiveWeights) {
  const baseline=results.find(r=>r.spec.baseline);
  if(!baseline)return [];
  const rows=results.map(result=>{
    const transfers=transferFor(result,baseline);
    const costs:Record<MetricKey,number>={peakOccupancy:result.peakOccupancy,queuePersonMinutes:result.queuePersonMinutes,
      clearance:result.clearanceSeconds??(CLEARANCE_LIMIT+1+result.clearanceRemaining),throughput:-result.throughputPerMinute,
      transfer:transfers.reduce((sum,z)=>sum+Math.max(0,z.excessDelta),0),rejected:result.rejected};
    return {result,transfers,costs};
  });
  const denominator=METRIC_KEYS.reduce((s,k)=>s+Math.max(0,weights[k]),0);
  return rows.map(row=>{
    const contributions=Object.fromEntries(METRIC_KEYS.map(k=>{
      const vals=rows.map(r=>r.costs[k]),lo=Math.min(...vals),hi=Math.max(...vals);
      return [k,denominator>0&&hi>lo?Math.max(0,weights[k])*(row.costs[k]-lo)/(hi-lo)/denominator:0];
    })) as Record<MetricKey,number>;
    return {...row,contributions,score:METRIC_KEYS.reduce((sum,k)=>sum+contributions[k],0)};
  }).sort((a,b)=>a.score-b.score||Number(b.result.spec.baseline)-Number(a.result.spec.baseline)||a.result.spec.id.localeCompare(b.result.spec.id));
}
