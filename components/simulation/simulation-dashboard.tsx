"use client";
import {useEffect,useRef,useState} from "react";
import {DT,Engine,defaults} from "@/lib/simulation/engine";
import {render} from "@/lib/simulation/render";
export default function SimulationDashboard(){
  const canvasRef=useRef<HTMLCanvasElement>(null),engineRef=useRef(new Engine());
  const running=useRef(false),rate=useRef(1),showHeat=useRef(true);
  const [playing,setPlaying]=useState(false),[speed,setSpeed]=useState(1),[heat,setHeat]=useState(true);
  const [config,setConfig]=useState({...defaults,gateRates:[...defaults.gateRates] as [number,number]});
  const [metrics,setMetrics]=useState(()=>engineRef.current.metrics());
  useEffect(()=>{running.current=playing;},[playing]);
  useEffect(()=>{rate.current=speed;},[speed]);
  useEffect(()=>{showHeat.current=heat;},[heat]);
  useEffect(()=>{
    let request=0,previous:number|undefined,accumulator=0,lastReport=0;
    const frame=(now:number)=>{
      if(previous===undefined)previous=now;
      const elapsed=Math.min(.25,(now-previous)/1000);previous=now;
      if(running.current){accumulator+=elapsed*rate.current;while(accumulator>=DT){engineRef.current.step();accumulator-=DT;}}
      else accumulator=0;
      if(canvasRef.current)render(canvasRef.current,engineRef.current,showHeat.current);
      if(now-lastReport>150){setMetrics(engineRef.current.metrics());lastReport=now;}
      request=requestAnimationFrame(frame);
    };
    request=requestAnimationFrame(frame);return()=>cancelAnimationFrame(request);
  },[]);
  const reset=()=>{setPlaying(false);running.current=false;engineRef.current=new Engine({...config,gateRates:[...config.gateRates] as [number,number]});setMetrics(engineRef.current.metrics());};
  const field=(name:string,value:number,change:(n:number)=>void,min:number,max:number,step=1)=>
    <label className="flex flex-col gap-1 text-xs text-slate-300" key={name}>{name}<input type="number" className="rounded border border-slate-600 bg-slate-950 p-2 text-white" min={min} max={max} step={step} value={value} onChange={e=>change(Math.max(min,Math.min(max,Number(e.target.value)||0)))}/></label>;
  return <main className="min-h-screen bg-[#090f1c] p-5 text-white md:p-8"><div className="mx-auto max-w-7xl space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm tracking-[.25em] text-cyan-400">KINETIC / DIGITAL TWIN</p><h1 className="text-3xl font-bold">Pedestrian flow simulation</h1><p className="text-sm text-slate-400">60 × 40 m college festival venue · two capacity-limited gates</p></div><div className="flex gap-2"><button className="rounded bg-cyan-500 px-4 py-2 font-medium text-slate-950" onClick={()=>setPlaying(true)}>Play</button><button className="rounded bg-slate-700 px-4 py-2" onClick={()=>setPlaying(false)}>Pause</button><button className="rounded bg-slate-700 px-4 py-2" onClick={reset}>Reset</button></div></header>
    <section className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">{([["Simulation time",metrics.time.toFixed(1)+" s"],["On site",metrics.occupancy],["Arrivals",metrics.arrivals],["Departures",metrics.departures],["Queued",metrics.queues.reduce((a,b)=>a+b,0)],["Average speed",metrics.averageSpeed.toFixed(2)+" m/s"],["Flow balance",metrics.arrivals-metrics.departures-metrics.occupancy]] as [string,string|number][]).map(([name,value])=><div className="rounded-xl border border-slate-700 bg-slate-900 p-4" key={name}><div className="text-xs text-slate-400">{name}</div><div className="mt-2 text-2xl font-semibold tabular-nums">{value}</div></div>)}</section>
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px]"><section className="overflow-hidden rounded-xl border border-slate-700 bg-slate-900 p-3"><canvas ref={canvasRef} width={1200} height={800} className="aspect-[3/2] w-full rounded bg-[#101b29]" aria-label="Live simulated pedestrian locations and density"/><p className="mt-2 text-xs text-slate-400">Blue: walking · amber: queued · green: exit gate · grey: obstacle</p></section>
    <aside className="space-y-4 rounded-xl border border-slate-700 bg-slate-900 p-4"><h2 className="font-semibold">Controls</h2><label className="block text-sm">Playback: {speed}×<input className="w-full" type="range" min=".25" max="8" step=".25" value={speed} onChange={e=>setSpeed(Number(e.target.value))}/></label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={heat} onChange={e=>setHeat(e.target.checked)}/> Density heatmap</label><p className="text-xs text-slate-400">Parameters apply when you press Reset.</p>
    <div className="grid grid-cols-2 gap-3">{field("Seed",config.seed,n=>setConfig(v=>({...v,seed:n})),0,2147483647)}{field("Arrivals / s",config.arrivalRate,n=>setConfig(v=>({...v,arrivalRate:n})),0,100,.5)}{field("Maximum crowd",config.maxCrowd,n=>setConfig(v=>({...v,maxCrowd:n})),1,3000)}{field("Walking m/s",config.speed,n=>setConfig(v=>({...v,speed:n})),.1,4,.1)}{field("Gate A / s",config.gateRates[0],n=>setConfig(v=>({...v,gateRates:[n,v.gateRates[1]]})),0,100,.5)}{field("Gate B / s",config.gateRates[1],n=>setConfig(v=>({...v,gateRates:[v.gateRates[0],n]})),0,100,.5)}</div>
    <div className="space-y-2 border-t border-slate-700 pt-4"><h2 className="font-semibold">Gate accounting</h2>{metrics.queues.map((q,i)=><div className="flex justify-between text-sm" key={i}><span>Gate {i?"B":"A"}</span><span>{q} queued / {metrics.gateDepartures[i]} exited</span></div>)}</div></aside></div>
    <section className="grid gap-3 md:grid-cols-3">{metrics.zones.map(z=><div className="rounded-xl border border-slate-700 bg-slate-900 p-4" key={z.name}><h3 className="font-medium">{z.name}</h3><p className="mt-2 text-2xl font-semibold">{z.occupancy} <span className="text-sm font-normal text-slate-400">people</span></p><p className="text-sm text-slate-400">{z.density.toFixed(3)} people/m²</p></div>)}</section>
  </div></main>;
}