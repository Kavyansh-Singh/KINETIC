"use client";
import { useEffect, useRef, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type ForecastItem = { horizon_minutes: 1 | 3 | 5; predicted_occupancy: number; predicted_density_per_m2: number; model_version: string; data_source: string; method: string };
type ApiResponse = { zone_id: string; forecasts: ForecastItem[] };
const API_URL = process.env.NEXT_PUBLIC_FORECAST_API_URL || "http://localhost:8000";

// Until the live simulation publishes telemetry, this is an explicitly labelled
// reproducible demo scenario. A live telemetry event can replace it at runtime.
export type ForecastTelemetry = {
  run_id?: string; zone_id: string; current_occupancy: number;
  occupancy_lags: [number, number, number]; inflow_per_min: number; outflow_per_min: number;
  area_m2: number; queue_length: number; average_speed_mps: number;
  neighbours: { occupancy: number; area_m2: number; inflow: number }[];
};
const demoTelemetry: ForecastTelemetry = {
  zone_id: "festival-plaza-demo", current_occupancy: 120,
  occupancy_lags: [116, 108, 99], inflow_per_min: 8, outflow_per_min: 5,
  area_m2: 1200, queue_length: 12, average_speed_mps: 1.1,
  neighbours: [{ occupancy: 60, area_m2: 800, inflow: 3 }]
};
/** undefined = explicitly labelled demo; null = real run waiting for telemetry. */
export function Forecast({ telemetry, elapsedSeconds }: { telemetry?: ForecastTelemetry | null; elapsedSeconds?: number } = {}) {
  const live = telemetry !== undefined;
  const runId = telemetry?.run_id;
  const [result, setResult] = useState<ApiResponse | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const latest = useRef<ForecastTelemetry | null>(null);
  useEffect(() => { latest.current = telemetry === undefined ? demoTelemetry : telemetry; }, [telemetry]);
  useEffect(() => {
    let active = true;
    let busy = false;
    let lastSuccess = "";
    let controller: AbortController | null = null;
    setResult(null); setError(""); setLoading(false);
    async function request() {
      const body = latest.current;
      if (!body || busy || !active) return;
      const fingerprint = JSON.stringify(body);
      if (fingerprint === lastSuccess) return;
      busy = true;
      setLoading(true);
      controller = new AbortController();
      const timeout = setTimeout(() => controller?.abort(), 8000);
      try {
        const response = await fetch(`${API_URL}/predict`, { method: "POST",
          headers: { "Content-Type": "application/json" }, body: fingerprint,
          signal: controller.signal });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json() as ApiResponse;
        if (!Array.isArray(data.forecasts) || data.forecasts.length !== 3) throw new Error("Invalid forecast response");
        if (active) {
          setResult(data);
          const trained = data.forecasts.filter(f => f.method === "scikit-learn").length;
          setError(trained === 3 ? "" : `Forecast service reachable, but only ${trained}/3 trained horizons loaded. Remaining values are mathematical baselines. Check /health and model files.`);
          lastSuccess = trained === 3 ? fingerprint : "";
        }
      } catch {
        if (active) {
          const horizons = [1, 3, 5] as const;
          setResult({ zone_id: body.zone_id, forecasts: horizons.map(h => {
            const occupancy = Math.max(0, body.current_occupancy + h * (body.inflow_per_min - body.outflow_per_min));
            return { horizon_minutes: h, predicted_occupancy: occupancy,
              predicted_density_per_m2: occupancy / body.area_m2, model_version: "local-flow-v1",
              data_source: live ? "live simulation telemetry" : "synthetic demo telemetry", method: "mathematical_baseline" };
          }) });
          setError(`ML service unavailable at ${API_URL}. Showing mathematical baseline, not trained AI. Start the Python forecast service.`);
        }
      } finally { clearTimeout(timeout); busy = false; if (active) setLoading(false); }
    }
    void request();
    const timer = setInterval(() => void request(), 2500);
    return () => { active = false; clearInterval(timer); controller?.abort(); };
  }, [live, runId]);
  const chartData = result?.forecasts.map(f => ({ time: `+${f.horizon_minutes} min`, occupancy: f.predicted_occupancy, density: f.predicted_density_per_m2 })) ?? [];
  const methods = [...new Set(result?.forecasts.map(f => f.method) ?? [])];
  return <section className="rounded-xl border border-slate-800 bg-[#0c1420] p-5">
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Crowd density forecast</h2><span className="rounded border border-cyan-800 px-2 py-1 text-xs text-cyan-300">{loading ? "Connecting…" : methods.length === 1 && methods[0] === "scikit-learn" ? "Trained ML forecast" : methods.includes("scikit-learn") ? "Mixed ML / baseline" : result ? "Mathematical baseline" : "Waiting for telemetry"}</span></div>
    <p className="mt-2 text-xs text-slate-400">{live ? "Live simulation telemetry" : "Demo scenario · not a saved venue"} · {result?.zone_id ?? "—"}</p>
    {live && telemetry == null && <p className="mt-2 text-sm text-slate-400">Start a valid saved-venue simulation to generate forecast inputs.</p>}
    {live && telemetry && (elapsedSeconds ?? 0) < 300 && <p className="mt-2 text-xs text-amber-300">Warm-up: missing 1/3/5-minute history uses the initial observation until enough simulation time has elapsed. Forecasts are exploratory.</p>}
    {error && <p role="status" className="mt-2 text-xs text-amber-300">{error}</p>}
    <div className="mt-4 h-52 w-full min-w-0"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData} margin={{ left: -15, right: 12, top: 10, bottom: 0 }}><CartesianGrid stroke="#253449" strokeDasharray="3 3" /><XAxis dataKey="time" tick={{ fill: "#94a3b8", fontSize: 11 }} /><YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} /><Tooltip contentStyle={{ background: "#0c1420", border: "1px solid #334155" }} /><Area type="monotone" dataKey="occupancy" name="Predicted people" stroke="#22d3ee" fill="#22d3ee" fillOpacity={0.12} isAnimationActive={false} /></AreaChart></ResponsiveContainer></div>
    <div className="mt-3 grid grid-cols-3 gap-2">{result?.forecasts.map(f => <div key={f.horizon_minutes} className="rounded-lg border border-slate-800 p-3"><p className="text-xs text-slate-400">{f.horizon_minutes}-min</p><p className="mt-1 text-lg font-semibold tabular-nums">{Math.round(f.predicted_occupancy)}</p><p className="text-[11px] text-slate-500">{f.predicted_density_per_m2.toFixed(3)} people/m²</p></div>)}</div>
    <p className="mt-3 text-[11px] text-slate-500">Model: {result?.forecasts[0]?.model_version ?? "—"} · Source: {result?.forecasts[0]?.data_source ?? "—"} · {result?.forecasts[0]?.method ?? "—"}</p>
  </section>;
}
