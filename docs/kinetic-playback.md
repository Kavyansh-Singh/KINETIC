# KINETIC simulation playback

## Routes
- /simulator: project picker plus a clearly labelled scripted festival renderer fixture.
- /simulator/[projectId]: authenticated, owner-scoped saved venue preview.
- Studio links to the saved venue preview; its Simulate button stays disabled
  until the real engine is connected.

## Engine integration
Implement PlaybackEngine in lib/kinetic/simulation/playback.ts and replace
the null factory in engine-connection.ts. The engine owns movement, collision
avoidance, routes, queues, metrics and density. The renderer never estimates
these from drawn pixels. readSnapshot must return a stable immutable snapshot
between steps, including a stable heatmap object until the map is updated.
Queue rows should be unique by object ID, with mutually exclusive memberships
if the total is to represent unique people. Missing metrics/queues/maps are null;
a measured empty queue list is []. Metrics are computed by the engine, not
hard-coded in the UI. The throughput shown is run-average exits per simulated
second, as defined by the existing SimulationMetrics contract.

The synchronous adapter expects step(dt) to perform exactly one fixed simulated
step, reset() to restore the initial deterministic state, and completed to stop
playback. It does not implement a Web Worker; move expensive engine work off the
main thread in a later asynchronous adapter. The fixed clock is independent
of requestAnimationFrame and uses a 10 ms interval with elapsed wall-time
accumulation. Speeds multiply time accumulation, never the step size.
A 250 ms wall gap and 48 steps/tick cap intentionally slow playback under
load; excess wall time is discarded rather than skipping simulated steps.
Pause clears fractional debt, Reset clears state and trails, and hiding the
tab pauses playback. React receives HUD-only data at 250 ms intervals during
normal playback and immediately for commands/completion/errors.

## Rendering
Canvas 2D uses world metres, uniform scale and aspect-preserving letterboxing.
DPR is capped at 2. Venue geometry and heatmap use cached canvases. Mean
density is rendered on a fixed 0–4+ people/m² visual scale, not a safety rating.
Agent circles use one batched fill; only active agents are drawn. Trails are
visual samples (every >=0.15 simulated seconds when rendered), using 24-point
typed-array rings for up to 2,000 agents. Navigation paths are optional and
capped at 200 paths / 256 points each. These caps affect only overlays, not the
engine, metrics or active agent count. Render on snapshot/size/layer changes
via requestAnimationFrame, not React state updates.

The fixture is intentionally scripted, with 48 agents and 42 simulated seconds.
Its metrics derive from the fixture positions and tagged holds; it is not
a validated simulation, not a camera feed and not a prediction. The real
project view never silently substitutes fixture data.

## Verification
The exact clock and fixture source blobs were executed with Node 22 type
transformation and their Git hashes matched the committed source. Assertions
passed for 1x/2x/5x/10x, uneven ticks, overload, reset, completion, and all 840
fixture steps (counts, queues, 84 density samples and final throughput).
Full Next.js build, Vitest, browser interaction, database integration and FPS
benchmarks remain unverified: dependency installation and cloning are blocked
by network access in the execution environment.

With dependencies installed, read the local Next.js documentation per AGENTS.md:
```sh
npx vitest run lib/kinetic/simulation/fixed-clock.test.ts lib/kinetic/simulation/renderer-fixture.test.ts
npx tsc --noEmit
npm run lint
npm run build
npm run dev
```
Open /simulator, play the fixture, change speed, pause, reset, toggle each layer,
resize and inspect queue lengths. Verify hidden-tab pause and cleanup when
navigating away. Open a saved project and confirm its layout is loaded, controls
are disabled and missing metrics display dashes until an engine is connected.
After real engine integration, profile 500, 2,000 and 10,000 agents on target
hardware, check main-thread responsiveness and actual simulation-step throughput,
and verify engine metrics against independent fixtures before claiming capacity.
