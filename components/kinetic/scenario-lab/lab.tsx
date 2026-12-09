"use client";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { recordScenarioDecision } from "@/app/(kinetic)/scenario-lab/actions";
import { DEFAULT_WEIGHTS, METRIC_KEYS, POLICY_NAMES, rankScenarios, specsFor, type MetricKey, type ObjectiveWeights, type ScenarioCapture, type ScenarioResult } from "@/lib/kinetic/experiments/scenario";
import type { ScenarioWorkerResponse } from "@/lib/kinetic/experiments/scenario.worker";
import type { Venue } from "@/lib/kinetic/venue";
import type { RoutePolicy } from "../../../simulation/src/engine";

const labels:Record<MetricKey,string>={peakOccupancy:"Peak occupancy",queuePersonMinutes:"Queue person-min",clearance:"Clearance time",throughput:"Throughput",transfer:"Transferred overload",rejected:"Rejected demand"};
const colors=["#94a3b8","#22d3ee","#a78bfa"];
const fmt=(n:number)=>n.toFixed(1);
function Replay({venue,result,seconds,color}:{venue:Venue;result:ScenarioResult;seconds:number;color:string}){
  const f=[...result.frames].reverse().find(f=>f.seconds<=seconds+.001)??result.frames[0];
  return <div className="min-w-0 rounded-lg border border-slate-700 p-3">
    <h4 className="font-semibold" style={{color}}>{result.spec.baseline?"Baseline · "+POLICY_NAMES[result.spec.policy]:POLICY_NAMES[result.spec.policy]}</h4>
    <p className="text-xs text-slate-400">{fmt(f.seconds)} s · {f.occupancy} present · {f.queued} queued · {f.departed} exited</p>
    <svg role="img" aria-label="Recorded scenario pedestrian positions" viewBox={`0 0 ${venue.widthMeters} ${venue.heightMeters}`} className="mt-3 h-44 w-full rounded bg-slate-950">
      {venue.zones.map(z=><rect key={z.id} x={z.position.x} y={z.position.y} width={z.widthMeters} height={z.heightMeters} fill={z.kind==="exit"?"#166534":z.kind==="entry"?"#155e75":z.kind==="wall"?"#94a3b8":"#334155"} fillOpacity={["entry","exit","wall"].includes(z.kind) ? .8 : .4} stroke="#475569" strokeWidth=".15"/>)}
      {f.positions.map((p,i)=><circle key={i} cx={p.x} cy={p.y} r={Math.max(.24,venue.widthMeters/280)} fill={color}/>)}
    </svg>
  </div>;
}
function Trend({results,metric,title}:{results:ScenarioResult[];metric:"occupancy"|"queued"|"departed";title:string}){
  const max=Math.max(1,...results.flatMap(r=>r.frames.map(f=>f[metric])));
  const horizon=results[0].horizonSeconds;
  return <div className="min-w-0 rounded-lg border border-slate-800 p-3"><h4 className="text-sm font-semibold">{title}</h4>
    <svg role="img" aria-label={title+" by seconds, common scale"} viewBox="0 0 300 135" className="w-full">
      {[0,.5,1].map(v=><g key={v}><line x1="35" x2="290" y1={115-v*100} y2={115-v*100} stroke="#334155"/><text x="2" y={118-v*100} fill="#94a3b8" fontSize="10">{Math.round(max*v)}</text></g>)}
      {results.map((r,i)=><polyline key={r.spec.id} fill="none" stroke={colors[i]} strokeWidth="1.8" points={r.frames.map(f=>`${35+255*f.seconds/horizon},${115-100*f[metric]/max}`).join(" ")}/>)}
      <text x="35" y="130" fill="#94a3b8" fontSize="10">0s</text><text x="290" y="130" textAnchor="end" fill="#94a3b8" fontSize="10">{horizon}s</text>
    </svg></div>;
}
export function ScenarioLab({venue,capture,projectId,layoutVersion,onClose,onApply}:{venue:Venue;capture:ScenarioCapture;projectId:string;layoutVersion:string;onClose:()=>void;onApply:(policy:RoutePolicy,recordId:string)=>boolean}){
  const [horizon,setHorizon]=useState(120);
  const [weights,setWeights]=useState<ObjectiveWeights>({...DEFAULT_WEIGHTS});
  const [results,setResults]=useState<ScenarioResult[]>([]);
  const [running,setRunning]=useState(false);
  const [error,setError]=useState("");
  const [seconds,setSeconds]=useState(0);
  const [playing,setPlaying]=useState(false);
  const [selected,setSelected]=useState("");
  const [confirmed,setConfirmed]=useState(false);
  const [saving,setSaving]=useState(false);
  const workers=useRef<Worker[]>([]);
  const generation=useRef(0);
  const decision=useRef<{fingerprint:string;id:string}|null>(null);
  const alive=useRef(true);
  const saveLock=useRef(false);
  const stopWorkers=()=>{generation.current++;workers.current.forEach(w=>w.terminate());workers.current=[];};
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;generation.current++;workers.current.forEach(w=>w.terminate());workers.current=[];};},[]);
  useEffect(()=>{
    if(!playing||!results.length||seconds>=results[0].horizonSeconds)return;
    const timer=setInterval(()=>setSeconds(s=>Math.min(results[0].horizonSeconds,s+2)),400);
    return()=>clearInterval(timer);
  },[playing,results,seconds]);
  const comparisonHorizon=results[0]?.horizonSeconds??horizon;
  const ranked=results.length===3?rankScenarios(results,weights):[];
  const baseline=ranked.find(r=>r.result.spec.baseline);
  const chosen=ranked.find(r=>r.result.spec.id===selected&&!r.result.spec.baseline);
  const validWeights=Object.values(weights).some(w=>w>0);
  function start(){
    stopWorkers();setRunning(true);setError("");setResults([]);setSelected("");setConfirmed(false);setSeconds(0);setPlaying(false);decision.current=null;
    const epoch=generation.current,specs=specsFor(capture.checkpoint.policy),done:ScenarioResult[]=[];
    const fail=(message:string)=>{if(generation.current!==epoch)return;stopWorkers();setError(message);setRunning(false);setResults([]);};
    try{
      for(const spec of specs){
        const worker=new Worker(new URL("../../../lib/kinetic/experiments/scenario.worker.ts",import.meta.url),{type:"module"});
        workers.current.push(worker);
        worker.onmessage=(event:MessageEvent<ScenarioWorkerResponse>)=>{
          if(epoch!==generation.current)return;
          if(!event.data.ok){fail(event.data.message);return;}
          done.push(event.data.result);worker.terminate();
          setResults(specs.flatMap(s=>done.filter(r=>r.spec.id===s.id)));
          if(done.length===specs.length){setRunning(false);stopWorkers();}
        };
        worker.onerror=()=>fail("Scenario worker failed to initialise or run. Check the browser console.");
        worker.onmessageerror=()=>fail("Scenario worker returned unreadable data.");
        worker.postMessage({checkpoint:capture.checkpoint,venue,horizonSeconds:horizon,spec});
      }
    }catch(e){fail(e instanceof Error?e.message:"Unable to start scenario workers.");}
  }
  function changeWeight(key:MetricKey,value:number){setWeights(old=>({...old,[key]:Math.min(10,Math.max(0,Number.isFinite(value)?value:0))}));setConfirmed(false);decision.current=null;}
  async function apply(){
    if(!chosen||!baseline||!confirmed||!validWeights||saveLock.current)return;
    saveLock.current=true;setSaving(true);setError("");
    const summarize=(row:ReturnType<typeof rankScenarios>[number])=>({
      peakOccupancy:row.result.peakOccupancy,queuePersonMinutes:row.result.queuePersonMinutes,
      clearanceSeconds:row.result.clearanceSeconds,clearanceRemaining:row.result.clearanceRemaining,
      throughputPerMinute:row.result.throughputPerMinute,offered:row.result.offered,admitted:row.result.admitted,rejected:row.result.rejected,transfer:row.costs.transfer
    });
    const fingerprint=JSON.stringify([selected,weights,comparisonHorizon,chosen.score,baseline.score]);
    if(decision.current?.fingerprint!==fingerprint)decision.current={fingerprint,id:crypto.randomUUID()};
    try{
      const response=await recordScenarioDecision({decisionId:decision.current.id,projectId,layoutVersion,runId:capture.runId,checkpointId:capture.id,tick:capture.checkpoint.tick,seed:capture.checkpoint.config.seed,policy:chosen.result.spec.policy,baselinePolicy:capture.checkpoint.policy,horizonSeconds:comparisonHorizon,weights,score:chosen.score,baselineScore:baseline.score,metrics:summarize(chosen),baselineMetrics:summarize(baseline),confirmed:true});
      if(!alive.current)return;
      if(!response.ok){setError(response.message);return;}
      if(!onApply(chosen.result.spec.policy,response.id))setError("Decision recorded but the live checkpoint is no longer current. No policy was applied.");
    }catch{if(alive.current)setError("Unable to record the decision. Main simulation was not changed. Retry the same confirmation.");}
    finally{saveLock.current=false;if(alive.current)setSaving(false);}
  }
  return <section className="space-y-4 rounded-xl border border-cyan-900 bg-[#0c1420] p-4" aria-label="Scenario Lab">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs uppercase tracking-widest text-cyan-400">Counterfactual analysis</p><h2 className="mt-1 text-xl font-semibold">Scenario Lab</h2><p className="text-sm text-slate-400">Main simulation frozen at {(capture.checkpoint.tick*.1).toFixed(1)}s · seed {capture.checkpoint.config.seed} · {capture.checkpoint.agents.length} pedestrians</p></div><Button variant="outline" disabled={saving} onClick={onClose}>Close without applying</Button></div>
    <p className="text-xs text-slate-400">Compare the current allocation policy against two alternatives. Only future admitted pedestrians receive alternative routes; existing paths and queues are preserved. Offered demand and random draws are identical. Actual admission can differ if a spawn is blocked or capacity is reached.</p>
    <div className="flex flex-wrap items-end gap-3"><label className="text-sm">Simulated horizon (10–300 s)<input type="number" min={10} max={300} step={1} disabled={running||saving} value={horizon} onChange={e=>setHorizon(Number(e.target.value))} className="ml-2 w-24 rounded border border-slate-700 bg-slate-950 p-2"/></label>
      <Button disabled={running||saving||!Number.isInteger(horizon)||horizon<10||horizon>300} onClick={start}>{running?"Comparing…":"Run all scenarios"}</Button>
      {running&&<Button variant="outline" onClick={()=>{stopWorkers();setRunning(false);setResults([]);}}>Cancel</Button>}
      <span role="status" className="text-xs text-slate-400">{results.length}/3 workers complete</span>
    </div>
    {error&&<p role="alert" className="rounded border border-red-900 p-3 text-sm text-red-300">{error}</p>}
    {ranked.length>0&&<>
      <div className="flex flex-wrap items-center gap-2"><Button size="sm" variant="outline" onClick={()=>{if(seconds>=comparisonHorizon){setSeconds(0);setPlaying(true);}else setPlaying(p=>!p);}}>{playing&&seconds<comparisonHorizon?"Pause replay":"Play replay"}</Button><input aria-label="Synchronized scenario replay time" type="range" min={0} max={comparisonHorizon} step={1} value={seconds} onChange={e=>{setPlaying(false);setSeconds(Number(e.target.value));}} className="min-w-32 flex-1"/><span className="text-sm tabular-nums">{seconds}s / {comparisonHorizon}s</span></div>
      <div className="grid gap-3 lg:grid-cols-3">{results.map((r,i)=><Replay key={r.spec.id} venue={venue} result={r} seconds={seconds} color={colors[i]}/>)}</div>
      <div className="grid gap-3 lg:grid-cols-3"><Trend results={results} metric="occupancy" title="Occupancy (people)"/><Trend results={results} metric="queued" title="Queued (people)"/><Trend results={results} metric="departed" title="Cumulative exits (people)"/></div>
      <div className="flex flex-wrap gap-3 text-xs">{results.map((r,i)=><span key={r.spec.id} style={{color:colors[i]}}>{r.spec.baseline?"Baseline":POLICY_NAMES[r.spec.policy]}</span>)}</div>
      <div className="overflow-x-auto"><table className="w-full text-left text-xs tabular-nums"><thead><tr>{["Rank / policy","Score ↓","Peak people","Queue person-min","Clearance after horizon","Throughput /min","Transferred overload person-min","Offered / admitted / rejected"].map(h=><th key={h} className="border-b border-slate-700 p-2">{h}</th>)}</tr></thead><tbody>{ranked.map((row,i)=><tr key={row.result.spec.id} className="border-b border-slate-800"><td className="p-2">{i+1}. {row.result.spec.baseline?"No intervention":POLICY_NAMES[row.result.spec.policy]}</td><td className="p-2">{row.score.toFixed(3)}</td><td className="p-2">{row.result.peakOccupancy}</td><td className="p-2">{fmt(row.result.queuePersonMinutes)}</td><td className="p-2">{row.result.clearanceSeconds==null?`>300s (${row.result.clearanceRemaining} remain)`:`${fmt(row.result.clearanceSeconds)}s`}</td><td className="p-2">{fmt(row.result.throughputPerMinute)}</td><td className="p-2">{fmt(row.costs.transfer)}</td><td className="p-2">{row.result.offered} / {row.result.admitted} / {row.result.rejected}</td></tr>)}</tbody></table></div>
      <div><h3 className="font-semibold">Objective weights (0–10)</h3><p className="mt-1 text-xs text-slate-400">Lower score is better. Each cost is min-max normalized across these three scenarios, multiplied by its weight and divided by the sum of weights. Throughput is negated; uncleared runs use 301 + remaining people as their clearance cost. Ties favor the baseline. Scores are relative, not safety ratings.</p><div className="mt-3 grid gap-2 sm:grid-cols-3">{METRIC_KEYS.map(key=><label key={key} className="text-xs">{labels[key]}<input type="number" min={0} max={10} step={1} value={weights[key]} disabled={saving} onChange={e=>changeWeight(key,Number(e.target.value))} className="ml-2 w-16 rounded border border-slate-700 bg-slate-950 p-1"/></label>)}</div>
        <details className="mt-2 text-xs text-slate-400"><summary className="cursor-pointer">Show normalized score contributions</summary>{ranked.map(r=><p key={r.result.spec.id} className="mt-2">{r.result.spec.id}: {METRIC_KEYS.map(k=>labels[k]+" "+r.contributions[k].toFixed(3)).join(" · ")}</p>)}</details>
      </div>
      <div><h3 className="font-semibold">Congestion transferred to downstream zones</h3><p className="text-xs text-slate-400">Changes versus baseline in sampled peak occupancy, person-minutes and over-capacity person-minutes, for exit/walkway/assembly/amenity zones. Overlapping zones are counted separately. Capacity zero means unknown.</p>
      {ranked.filter(r=>!r.result.spec.baseline).map(r=><div key={r.result.spec.id} className="mt-3 overflow-x-auto"><h4 className="text-sm font-medium">{POLICY_NAMES[r.result.spec.policy]}</h4><table className="w-full text-left text-xs"><thead><tr>{["Zone","Peak Δ","Exposure Δ","Overload Δ"].map(x=><th className="p-2" key={x}>{x}</th>)}</tr></thead><tbody>{r.transfers.map(z=><tr key={z.id} className="border-t border-slate-800"><td className="p-2">{z.name}</td><td className="p-2">{z.peakDelta}</td><td className="p-2">{fmt(z.exposureDelta)}</td><td className="p-2">{fmt(z.excessDelta)}</td></tr>)}</tbody></table></div>)}</div>
      <div className="rounded-lg border border-amber-800 p-3"><h3 className="font-semibold">Operator decision</h3><p className="text-xs text-slate-400">The lab never applies a recommendation automatically. Confirmation records a simulation-only decision in Supabase before changing future route allocation in the paused main simulation. It does not control a real venue.</p>
        <label className="mt-3 block text-sm">Select intervention<select className="ml-2 rounded border border-slate-700 bg-slate-950 p-2" disabled={saving} value={selected} onChange={e=>{setSelected(e.target.value);setConfirmed(false);decision.current=null;}}><option value="">Keep baseline / choose manually</option>{ranked.filter(r=>!r.result.spec.baseline).map(r=><option key={r.result.spec.id} value={r.result.spec.id}>{POLICY_NAMES[r.result.spec.policy]} · {r.score.toFixed(3)}</option>)}</select></label>
        <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={confirmed} disabled={!chosen||saving} onChange={e=>setConfirmed(e.target.checked)}/>I confirm the selected policy for this simulation checkpoint only.</label><Button className="mt-3" disabled={!chosen||!confirmed||!validWeights||saving} onClick={()=>void apply()}>{saving?"Recording decision…":"Confirm and apply to paused simulation"}</Button>
        {!validWeights&&<p className="mt-2 text-xs text-amber-300">Set at least one positive objective weight.</p>}
      </div>
    </>}
    <p className="text-xs text-slate-500">Exploratory simulation only. Clearance is a separate drain run with arrivals stopped at the horizon, capped at 300s. Scenarios may extend beyond the main run's fixed duration; confirmed policies affect only its remaining time.</p>
  </section>;
}
