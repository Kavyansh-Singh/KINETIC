# Saved venue simulation integration

The Next.js player imports the deterministic engine from simulation/src/engine.ts.
The original standalone festival remains the default Engine configuration;
the saved-venue player passes an explicit geometry and uses no scripted fallback.
The generic /simulator fixture remains labelled as a renderer development fixture.

## Run a saved venue

Create or open a venue, add at least one entrance and exit, set an entrance's
arrival rate above zero, and save. Click Simulate in Studio after the save
completes. Play, pause, reset, speed, navigation paths, trails, mean sampled
density and queue counts use actual engine state. Invalid gate geometry or
unreachable entrances report an error while retaining the saved map.

## Current assumptions and limits

- Metres and seconds; gate centres are spawn and exit targets. Rates are
  converted from people/minute to people/second. Seed 42, nominal speed
  1.4 m/s, 0.1 s fixed steps, 300 s duration and max 350 concurrent agents.
  No arrivals after completion; reset starts a new identical run.
- Walls, stages, food stalls, seating and washrooms are solid rectangular
  obstacles. Other objects are walkable, with no attraction/dwell behavior yet.
  Rotated footprints use the editor's stored world-aligned width and height.
- Routing is direct when clear, otherwise a bounded four-neighbour grid with
  swept-disk clearance and shortcutting. Narrow corridors may be missed at
  grid resolution. Connections, capacity and directionality are not used yet.
- Gate service is FIFO with logical rather than physically spaced queues.
  Agents at one gate can overlap; soft repulsion does not guarantee separation.
  Admitted arrivals may be below requested demand due to blocked spawn points
  and the concurrent population cap. Zero exit rate is a closed gate with
  queued agents. A run stops at its duration limit, not necessarily evacuation.
- Density uses one-second samples, full cell area (not obstacle-subtracted
  walkable area), including empty samples. Paths are limited to 200 agents
  for display. No live camera data, forecasting or safety certification.
- No database run, telemetry or prediction writes. Confirmed Scenario Lab decisions are recorded in existing interventions; see docs/scenario-lab.md. No new SQL migration.
- Prototype limits: 1000 m dimensions, 16 entry/exit gates each, 200 obstacles,
  6000 arrivals/min per entry and 600 exits/min per exit.

## Verification

From the repo root (after npm ci and reading installed Next.js guides):
```sh
npx vitest run lib/kinetic/simulation/engine-connection.test.ts
npx tsc --noEmit
npm run build
cd simulation
npm test
```
The standalone compiled dist remains the previous default festival build;
npm test/build regenerates it. Test an open route, a wall detour, blocked
route, closed exit, play/pause/reset, speed, trails and density in the browser.
No dependency-backed test execution or live browser check was possible
in the connector environment; tests are added for local verification.
