"use client";

import { useEffect, useRef, useState } from "react";
import { Play, Pause, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CanvasRenderer, type RenderOptions } from "@/lib/kinetic/simulation/canvas-renderer";
import { FixedStepClock } from "@/lib/kinetic/simulation/fixed-clock";
import { PLAYBACK_SPEEDS, type PlaybackEngine, type PlaybackSnapshot, type PlaybackSpeed } from "@/lib/kinetic/simulation/playback";
import { createRendererFixture } from "@/lib/kinetic/simulation/renderer-fixture";
import { createProjectEngine, type ProjectPlaybackEngine } from "@/lib/kinetic/simulation/engine-connection";
import { ScenarioLab } from "@/components/kinetic/scenario-lab/lab";
import { POLICY_NAMES, type ScenarioCapture } from "@/lib/kinetic/experiments/scenario";
import type { RoutePolicy } from "../../../simulation/src/engine";
import type { Venue } from "@/lib/kinetic/venue";
import { Forecast, type ForecastTelemetry } from "@/components/kinetic/forecast";

type Phase = "idle" | "playing" | "paused" | "completed" | "unavailable" | "failed";
interface Commands { play(): void; pause(): void; reset(): void; speed(value: PlaybackSpeed): void; layers(value: RenderOptions): void; capture(): ScenarioCapture | null; release(id: string): void; apply(id: string, policy: RoutePolicy): boolean }
type HudFrame = Pick<PlaybackSnapshot, "elapsedSeconds" | "metrics" | "queues" | "completed"> & { heatmapSampleCount: number | null };
interface Hud { phase: Phase; frame: HudFrame | null; limited: boolean; error: string }
const initialHud: Hud = { phase: "idle", frame: null, limited: false, error: "" };

export function SimulationPlayer({ venue, fixture = false, projectId, layoutVersion }: { venue: Venue; fixture?: boolean; projectId?: string; layoutVersion?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const commands = useRef<Commands | null>(null);
  const [hud, setHud] = useState<Hud>(initialHud);
  const [telemetry, setTelemetry] = useState<ForecastTelemetry | null>(null);
  const [capture, setCapture] = useState<ScenarioCapture | null>(null);
  const [policy, setPolicy] = useState<RoutePolicy>("uniform");
  const [decisionMessage, setDecisionMessage] = useState("");
  const [speed, setSpeed] = useState<PlaybackSpeed>(1);
  const [layers, setLayers] = useState<RenderOptions>({ trails: false, heatmap: true, paths: false });
  const speedRef = useRef<PlaybackSpeed>(1);
  const layersRef = useRef<RenderOptions>({ trails: false, heatmap: true, paths: false });

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    let engine: PlaybackEngine | null = null;
    let projectEngine: ProjectPlaybackEngine | null = null;
    let locked: ScenarioCapture | null = null;
    setCapture(null); setPolicy("uniform"); setDecisionMessage("");
    let renderer: CanvasRenderer;
    let clock: FixedStepClock | null = null;
    let initialError = "";
    try {
      renderer = new CanvasRenderer(element, venue);
    } catch {
      setHud({ phase: "failed", frame: null, limited: false, error: "Unable to initialise canvas or engine." });
      return;
    }
    try {
      if (fixture) engine = createRendererFixture();
      else { projectEngine = createProjectEngine(venue); engine = projectEngine; }
      clock = engine ? new FixedStepClock(engine.fixedStepSeconds) : null;
    } catch (cause) {
      engine = null;
      initialError = cause instanceof Error ? cause.message : "Unable to initialise simulation engine.";
    }
    let phase: Phase = engine ? "idle" : "unavailable";
    let playbackSpeed: PlaybackSpeed = speedRef.current;
    let options: RenderOptions = layersRef.current;
    let snapshot: PlaybackSnapshot | null = null;
    let drawn: PlaybackSnapshot | null = null;
    let dirty = true;
    let limited = false;
    let error = initialError;
    let lastTick = performance.now();
    let lastHud = -Infinity;
    let raf = 0;
    let timer: ReturnType<typeof setInterval> | null = null;
    let runId = crypto.randomUUID();
    const history: { time: number; occupancy: number; spawned: number; exited: number }[] = [];
    setTelemetry(null);
    const publish = () => {
      const measured = snapshot?.metrics;
      // Keep fixtures separate from real forecasts. Rates use a rolling simulated minute.
      if (!fixture && measured) {
        const elapsed = measured.elapsedSeconds;
        const current = { time: elapsed, occupancy: measured.activePedestrianCount, spawned: measured.spawnedPedestrianCount, exited: measured.exitedPedestrianCount };
        if (!history.length || elapsed > history[history.length - 1].time) history.push(current);
        while (history.length > 1 && elapsed - history[1].time > 360) history.shift();
        const at = (secondsAgo: number) => {
          const t = elapsed - secondsAgo;
          for (let i = history.length - 1; i >= 0; i--) if (history[i].time <= t) return history[i];
          return history[0] ?? current;
        };
        const base = at(60);
        const minutes = (elapsed - base.time) / 60;
        if (elapsed > 0) {
          const detail: ForecastTelemetry = {
            run_id: runId, zone_id: projectId ?? "whole-venue",
            current_occupancy: current.occupancy,
            occupancy_lags: [at(60).occupancy, at(180).occupancy, at(300).occupancy],
            inflow_per_min: minutes > 0 ? Math.max(0, current.spawned - base.spawned) / minutes : 0,
            outflow_per_min: minutes > 0 ? Math.max(0, current.exited - base.exited) / minutes : 0,
            area_m2: Math.max(1, venue.widthMeters * venue.heightMeters),
            queue_length: (snapshot?.queues ?? []).reduce((total, queue) => total + queue.peopleCount, 0),
            average_speed_mps: measured.meanSpeedMetersPerSecond ?? 0,
            neighbours: [],
          };
          setTelemetry(detail);
          window.dispatchEvent(new CustomEvent("kinetic:telemetry", { detail }));
        }
      }
      // The HUD is the only React-facing simulation update: no agent components.
      setHud({ phase, frame: snapshot ? { elapsedSeconds: snapshot.elapsedSeconds, metrics: snapshot.metrics, queues: snapshot.queues, completed: snapshot.completed, heatmapSampleCount: snapshot.heatmap?.sampleCount ?? null } : null, limited, error });
      lastHud = performance.now();
    };
    const stopTimer = () => { if (timer !== null) clearInterval(timer); timer = null; };
    const fail = (message: string) => {
      stopTimer();
      clock?.clear();
      phase = "failed";
      error = message;
      publish();
    };
    try { snapshot = engine?.readSnapshot() ?? null; }
    catch { fail("Unable to read engine state."); }
    const tick = () => {
      if (!engine || !clock || phase !== "playing") return;
      const now = performance.now();
      const elapsed = (now - lastTick) / 1000;
      lastTick = now;
      try {
        const result = clock.advance(elapsed, playbackSpeed, dt => {
          engine!.step(dt);
          snapshot = engine!.readSnapshot();
          return snapshot.completed;
        });
        limited = result.limited || (limited && now - lastHud < 250);
        if (result.completed) { phase = "completed"; stopTimer(); publish(); }
        else if (now - lastHud >= 250) publish();
      } catch { fail("Engine step failed. Reset to retry."); }
    };
    const pause = () => {
      if (phase !== "playing") return;
      stopTimer();
      clock?.clear();
      phase = "paused";
      publish();
    };
    commands.current = {
      play() {
        if (locked || !engine || !clock || phase === "playing" || phase === "failed" || snapshot?.completed) return;
        clock.clear();
        lastTick = performance.now();
        phase = "playing";
        limited = false;
        publish();
        timer = setInterval(tick, 10);
      },
      pause,
      reset() {
        if (locked || !engine) return;
        stopTimer();
        clock?.clear();
        try {
          engine.reset();
          setPolicy("uniform"); setDecisionMessage("");
          runId = crypto.randomUUID(); history.length = 0; setTelemetry(null);
          snapshot = engine.readSnapshot();
          renderer.clearHistory();
          dirty = true;
          phase = "idle";
          error = "";
          limited = false;
          publish();
        } catch { fail("Engine reset failed."); }
      },
      speed(value) {
        if (locked) return;
        if (phase === "playing") tick(); // settle time at the old speed
        playbackSpeed = value;
        lastTick = performance.now();
        publish();
      },
      capture() {
        if (locked || !projectEngine || !snapshot || snapshot.completed || phase === "failed" || !projectId || !layoutVersion) return null;
        pause();
        if (phase === "idle") { phase = "paused"; publish(); }
        locked = { id: crypto.randomUUID(), runId, checkpoint: projectEngine.checkpoint() };
        return locked;
      },
      release(id) { if (locked?.id === id) locked = null; },
      apply(id, nextPolicy) {
        if (!projectEngine || !locked || locked.id !== id || locked.runId !== runId || locked.checkpoint.tick !== projectEngine.checkpoint().tick || snapshot?.completed || phase === "failed") return false;
        projectEngine.setRoutePolicy(nextPolicy);
        setPolicy(nextPolicy);
        locked = null;
        publish();
        return true;
      },
      layers(value) {
        if (options.trails !== value.trails) renderer.clearHistory();
        options = value;
        dirty = true;
      },
    };
    const resize = () => {
      const rect = element.getBoundingClientRect();
      renderer.resize(rect.width, rect.height, window.devicePixelRatio || 1);
      dirty = true;
    };
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    window.addEventListener("resize", resize);
    resize();
    const paint = () => {
      try {
        if (dirty || drawn !== snapshot) {
          renderer.draw(snapshot, options);
          drawn = snapshot;
          dirty = false;
        }
        raf = requestAnimationFrame(paint);
      } catch { fail("Canvas rendering failed."); }
    };
    raf = requestAnimationFrame(paint);
    const visibility = () => { if (document.hidden) pause(); };
    document.addEventListener("visibilitychange", visibility);
    publish();
    return () => {
      commands.current = null;
      stopTimer();
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [venue, fixture, projectId, layoutVersion]);

  const metrics = hud.frame?.metrics;
  const queues = hud.frame?.queues;
  const available = hud.phase !== "unavailable" && hud.frame !== null;
  const playing = hud.phase === "playing";
  const changeSpeed = (value: PlaybackSpeed) => { speedRef.current = value; setSpeed(value); commands.current?.speed(value); };
  const toggle = (key: keyof RenderOptions) => {
    const next = { ...layersRef.current, [key]: !layersRef.current[key] };
    layersRef.current = next;
    setLayers(next);
    commands.current?.layers(next);
  };
  const stats = [
    { label: "Active pedestrians", value: metrics?.activePedestrianCount ?? "—" },
    { label: "Elapsed simulation", value: hud.frame ? hud.frame.elapsedSeconds.toFixed(1) + " s" : "—" },
    { label: "Mean exit throughput", value: metrics?.exitThroughputPeoplePerSecond == null ? "—" : metrics.exitThroughputPeoplePerSecond.toFixed(2) + " /s" },
    { label: "People in queues", value: queues ? queues.reduce((n, q) => n + q.peopleCount, 0) : "—" },
  ];
  return <section className="space-y-4" aria-label="Simulation playback">
    <div className="rounded-xl border border-slate-800 bg-[#0c1420] p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button className="bg-cyan-400 text-slate-950 hover:bg-cyan-300" disabled={!!capture || !available || playing || hud.phase === "completed" || hud.phase === "failed"} onClick={() => commands.current?.play()}><Play />Play</Button>
        <Button variant="outline" disabled={!playing} onClick={() => commands.current?.pause()}><Pause />Pause</Button>
        <Button variant="outline" disabled={!!capture || !available} onClick={() => commands.current?.reset()}><RotateCcw />Reset</Button>
        <div className="flex flex-wrap gap-1" aria-label="Playback speed">{PLAYBACK_SPEEDS.map(value => <Button key={value} size="sm" variant={speed === value ? "secondary" : "ghost"} aria-pressed={speed === value} disabled={!!capture || !available} onClick={() => changeSpeed(value)}>{value}x</Button>)}</div>
        {!fixture && projectId && layoutVersion && <Button variant="outline" disabled={!!capture || !available || hud.phase === "completed" || hud.phase === "failed"} onClick={() => { const c = commands.current?.capture(); if (c) { setCapture(c); setDecisionMessage(""); requestAnimationFrame(() => document.getElementById("scenario-lab")?.scrollIntoView({block:"start",behavior:"smooth"})); } }}>Clone into Scenario Lab</Button>}
        <span role="status" className="ml-auto text-sm text-slate-400">{hud.phase === "unavailable" ? "Layout needs attention" : hud.phase}</span>
      </div>
      {fixture ? <p className="mt-3 text-xs text-amber-300">Scripted renderer fixture · not a crowd simulation or prediction</p> : <p className="mt-3 text-xs text-slate-400">Live prototype · 300 simulated seconds · up to 350 active agents · entrances and exits use saved rates. Walls, stages, seating, food stalls and washrooms are solid obstacles; queues are logical. Results are not safety-certified or persisted.</p>}
      {!fixture && <p className="mt-2 text-xs text-cyan-300">Route policy: {POLICY_NAMES[policy]}{capture ? " · main run frozen for comparison" : ""}</p>}
      {decisionMessage && <p role="status" className="mt-2 text-sm text-emerald-300">{decisionMessage}</p>}
      {hud.limited && <p className="mt-2 text-xs text-amber-300">Device cannot keep up with requested speed; playback is slowing to preserve the fixed timestep.</p>}
      {hud.error && <p role="alert" className="mt-2 text-sm text-red-300">{hud.error}</p>}
    </div>
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{stats.map(stat => <div key={stat.label} className="rounded-xl border border-slate-800 bg-[#0c1420] p-4"><p className="text-xs text-slate-400">{stat.label}</p><p className="mt-2 text-xl font-semibold tabular-nums">{stat.value}</p></div>)}</div>
    <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_240px]">
      <div className="min-w-0 rounded-xl border border-slate-800 bg-[#0c1420] p-3 sm:p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Simulation canvas</h2><div className="flex flex-wrap gap-3 text-xs text-slate-300">{(["trails", "heatmap", "paths"] as const).map(key => <label key={key} className="flex items-center gap-1.5"><input type="checkbox" checked={layers[key]} onChange={() => toggle(key)} />{key === "paths" ? "Navigation paths" : key === "heatmap" ? "Density heatmap" : "Trails"}</label>)}</div></div>
        <canvas ref={canvas} role="img" aria-label="Venue and pedestrian simulation visualization" className="block h-[360px] w-full rounded-lg bg-[#080d16] sm:h-[500px]" />
        <p className="mt-2 text-xs text-slate-400">{venue.widthMeters} × {venue.heightMeters} m · Cyan dots: active agents. Heatmap: sampled mean density (people/m²), 0–4+ visual scale, not safety thresholds.</p>
        {layers.heatmap && <div className="mt-2 flex max-w-64 items-center gap-2 text-[11px] text-slate-400"><span>0</span><div aria-hidden="true" className="h-2 flex-1 rounded bg-gradient-to-r from-sky-500 via-lime-400 to-red-500" /><span>4+ people/m²</span></div>}
        <p className="mt-1 text-xs text-slate-500">Trails limited to 2,000 agents; optional paths to 200 agents. All active pedestrians are drawn.</p>
      </div>
      <aside className="rounded-xl border border-slate-800 bg-[#0c1420] p-4"><h2 className="font-semibold">Queue lengths</h2><p className="mt-1 text-xs text-slate-400">From engine queue metrics</p>{queues == null ? <p className="mt-4 text-sm text-slate-400">Queue data unavailable.</p> : queues.length === 0 ? <p className="mt-4 text-sm text-slate-400">No queues reported.</p> : <div className="mt-3 divide-y divide-slate-800">{queues.map(q => <div key={q.objectId} className="flex justify-between gap-2 py-3 text-sm"><span>{venue.zones.find(z => z.id === q.objectId)?.name ?? q.objectId}</span><span className="tabular-nums text-cyan-300">{q.peopleCount}</span></div>)}</div>}{hud.frame && <p className="mt-4 text-xs text-slate-400">{hud.frame.heatmapSampleCount !== null ? "Density samples: " + hud.frame.heatmapSampleCount : "Density samples unavailable"}</p>}</aside>
    </div>
    {!fixture && projectId && layoutVersion && <div id="scenario-lab">{capture ? <ScenarioLab key={capture.id} venue={venue} capture={capture} projectId={projectId} layoutVersion={layoutVersion}
      onClose={() => { commands.current?.release(capture.id); setCapture(null); }}
      onApply={(next, recordId) => { if (!commands.current?.apply(capture.id, next)) return false; setCapture(null); setDecisionMessage("Policy applied to the paused simulation. Decision recorded: " + recordId + ". Press Play to continue."); return true; }}
      /> : <p className="rounded-lg border border-slate-800 p-3 text-sm text-slate-400">Scenario Lab: run or pause this venue, then choose Clone into Scenario Lab to compare independent futures without changing the current simulation.</p>}</div>}
    {!fixture && <Forecast telemetry={telemetry} elapsedSeconds={hud.frame?.elapsedSeconds} />}
  </section>;
}
