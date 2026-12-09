"use client";
import { useEffect, useMemo, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type ForecastItem = { horizon_minutes: 1 | 3 | 5; predicted_occupancy: number; predicted_density_per_m2: number; model_version: string; data_source: string; method: string };
type ApiResponse = { zone_id: string; forecasts: ForecastItem[] };
const API_URL = process.env.NEXT_PUBLIC_FORECAST_API_URL || "http://localhost:8000";

// Until the live simulation publishes telemetry, this is an explicitly labelled
// reproducible demo scenario. A live telemetry event can replace it at runtime.
const demoTelemetry = {
  zone_id: "festival-plaza-demo", current_occupancy: 120,
  occupancy_lags: [116, 108, 99], inflow_per_min: 8, outflow_per_min: 5,
  area_m2: 1200, queue_length: 12, average_speed_mps: 1.1,
  neighbours: [{ occupancy: 60, area_m2: 800, inflow: 3 }]
};
export function Forecast() {
  const [result, setResult] = useState<ApiResponse | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [live, setLive] = useState(false);
  const payload = useMemo(() => ({ ...demoTelemetry }), []);
  useEffect(() => {
    let active = true;
    const onTelemetry = (event: Event) => {
      const detail = (event as CustomEvent<typeof demoTelemetry>).detail;
      if (detail && active) { setLive(true); void request(detail); }
    };
    async function request(body: typeof demoTelemetry) {
      setLoading(true);
      try {
        const response = await fetch(`${API_URL}/predict`, { method: "POST",
          headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
          signal: AbortSignal.timeout(4500) });
        if (!response.ok) throw new Error(`Forecast API returned ${response.status}`);
        const data = await response.json() as ApiResponse;
        if (active) { setResult(data); setError(""); }
      } catch {
        if (active) {
          const horizons = [1, 3, 5] as const;
          setResult({ zone_id: body.zone_id, forecasts: horizons.map(h => {
            const occupancy = Math.max(0, body.current_occupancy + h * (body.inflow_per_min - body.outflow_per_min));
            return { horizon_minutes: h, predicted_occupancy: occupancy,
              predicted_density_per_m2: occupancy / body.area_m2, model_version: "local-flow-v1",
              data_source: live ? "live simulation telemetry" : "synthetic demo telemetry", method: "mathematical_baseline" };
          }) });
          setError("ML service unavailable — showing deterministic mathematical baseline.");
        }
      } finally { if (active) setLoading(false); }
    }
    window.addEventListener("kinetic:telemetry", onTelemetry);
    void request(payload);
    return () => { active = false; window.removeEventListener("kinetic:telemetry", onTelemetry); };
  }, [payload]);
  const chartData = result?.forecasts.map(f => ({ time: `+${f.horizon_minutes} min`, occupancy: f.predicted_occupancy, density: f.predicted_density_per_m2 })) ?? [];
  const methods = [...new Set(result?.forecasts.map(f => f.method) ?? [])];
  return <section className="rounded-xl border border-slate-800 bg-[#0c1420] p-5">
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Crowd density forecast</h2><span className="rounded border border-cyan-800 px-2 py-1 text-xs text-cyan-300">{loading ? "Connecting…" : methods.includes("scikit-learn") ? "ML forecast" : "Mathematical baseline"}</span></div>
    <p className="mt-2 text-xs text-slate-400">{live ? "Live simulation telemetry" : "Demo scenario · waiting for live simulation telemetry"} · {result?.zone_id ?? "—"}</p>
    {error && <p role="status" className="mt-2 text-xs text-amber-300">{error}</p>}
    <div className="mt-4 h-52 w-full min-w-0"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData} margin={{ left: -15, right: 12, top: 10, bottom: 0 }}><CartesianGrid stroke="#253449" strokeDasharray="3 3" /><XAxis dataKey="time" tick={{ fill: "#94a3b8", fontSize: 11 }} /><YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} /><Tooltip contentStyle={{ background: "#0c1420", border: "1px solid #334155" }} /><Area type="monotone" dataKey="occupancy" name="Predicted people" stroke="#22d3ee" fill="#22d3ee" fillOpacity={0.12} isAnimationActive={false} /></AreaChart></ResponsiveContainer></div>
    <div className="mt-3 grid grid-cols-3 gap-2">{result?.forecasts.map(f => <div key={f.horizon_minutes} className="rounded-lg border border-slate-800 p-3"><p className="text-xs text-slate-400">{f.horizon_minutes}-min</p><p className="mt-1 text-lg font-semibold tabular-nums">{Math.round(f.predicted_occupancy)}</p><p className="text-[11px] text-slate-500">{f.predicted_density_per_m2.toFixed(3)} people/m²</p></div>)}</div>
    <p className="mt-3 text-[11px] text-slate-500">Model: {result?.forecasts[0]?.model_version ?? "—"} · Source: {result?.forecasts[0]?.data_source ?? "—"} · {result?.forecasts[0]?.method ?? "—"}</p>
  </section>;
}
