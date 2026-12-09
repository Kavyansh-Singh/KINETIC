import { CameraIntelligence } from "@/components/kinetic/camera-intelligence";
export default function Page() {
  return <main className="space-y-5 p-4 text-slate-100 md:p-6">
    <div><p className="text-xs font-medium uppercase tracking-[0.2em] text-cyan-400">Observation layer</p><h1 className="mt-1 text-2xl font-semibold">Camera Intelligence</h1><p className="mt-2 max-w-3xl text-sm text-slate-400">Estimate zone occupancy and pedestrian flow from uploaded footage using anonymous temporary tracking. Camera observations remain distinct from synthetic simulation telemetry.</p></div>
    <CameraIntelligence />
  </main>;
}
