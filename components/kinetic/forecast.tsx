"use client";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Tooltip } from "recharts";

const sample = [{ time: "00:00", density: 0.4 }, { time: "00:15", density: 0.8 }, { time: "00:30", density: 1.1 }, { time: "00:45", density: 0.7 }, { time: "01:00", density: 0.9 }];
export function Forecast() {
  return <section className="rounded-xl border border-slate-800 bg-[#0c1420] p-5">
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Forecast workspace</h2><span className="rounded border border-amber-700/60 px-2 py-1 text-xs text-amber-300">Sample observations</span></div>
    <p className="mt-2 text-xs text-slate-400">Illustrative historical density only. No model connected; forecast unavailable.</p>
    <div className="mt-4 h-52 w-full min-w-0"><ResponsiveContainer width="100%" height="100%"><AreaChart data={sample} margin={{ left: -15, right: 12, top: 10, bottom: 0 }}><CartesianGrid stroke="#253449" strokeDasharray="3 3" /><XAxis dataKey="time" tick={{ fill: "#94a3b8", fontSize: 11 }} /><YAxis unit="/m²" tick={{ fill: "#94a3b8", fontSize: 11 }} /><Tooltip contentStyle={{ background: "#0c1420", border: "1px solid #334155" }} /><Area type="linear" dataKey="density" name="Sample density" stroke="#22d3ee" fill="#22d3ee" fillOpacity={0.12} isAnimationActive={false} /></AreaChart></ResponsiveContainer></div>
  </section>;
}
