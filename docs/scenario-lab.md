# KINETIC Scenario Lab

## Operator workflow

1. Open a saved venue in Simulator (or select it from Scenario Lab in the sidebar).
2. Run the simulation to a meaningful time. Select **Clone into Scenario Lab**.
   The main engine is paused and cannot advance/reset while the lab is open.
3. Set a simulated horizon (10–300 seconds) and choose **Run all scenarios**.
   Three independent Web Workers run headlessly from the same checkpoint.
   Cancel terminates the workers; closing discards alternatives without applying.
4. Replay snapshots synchronously (2-second samples), inspect time-series charts,
   downstream zone changes and score contributions. Change objective weights.
5. Select a non-baseline policy and explicitly confirm. The server verifies venue
   ownership and layout revision and records the operator's decision before
   the client applies the policy to the still-current paused run. Press Play
   to resume. Existing agents and queues retain their routes.

Use a venue with two or more reachable exits of different service rates to
see useful policy differences. One exit may produce identical outcomes.

## Reproducibility

EngineCheckpoint version 1 copies config and initial seed, geometry, active agents
(including their remaining paths, speeds and spawn ticks), FIFO queues, time,
cumulative counts, RNG state, fractional demand, service credits, and current
route policy. Derived route caches are rebuilt deterministically. The checkpoint
is in browser memory, not a saved run. Renderer history and historical density
are not needed for headless future simulations.

For saved venues every offered arrival consumes the same two random draws
(route selection and speed), whether or not admitted. This creates a common
random stream and identical offered demand across policies. Actual admissions
can differ due to spawn collisions and the engine's concurrency cap; rejected
demand is displayed and penalized in the objective. This changes the saved-venue
random sequence relative to the previous engine version, but not the standalone
default festival sequence. Comparisons do not mix different engine versions.

## Policies

- No intervention: retain the checkpoint's current policy (initially uniform).
- Uniform: draw among all reachable exits, including closed exits, for the
  existing baseline behavior.
- Capacity weighted: allocate future entrants by reachable open gate service
  rates. If all reachable exits are closed, retain uniform allocation.
- Capacity + estimated delay: minimize travel distance / nominal speed plus
  assigned load / gate service rate, with additional cost when assigned load
  exceeds configured gate capacity. Random tie-break uses the same route draw.
  No rerouting of existing pedestrians. No automatic real-world intervention.

When a previous policy has been applied, the baseline retains it and the two
other policies become alternatives. The main engine still has its original
300-second run duration; scenario futures can extend beyond that duration.

## Metrics and objective

All three comparison horizons are identical. Peak total active occupancy is
tracked every 0.1 s. Queue person-minutes integrate logical exit queue size
times dt / 60. Throughput is departures during horizon divided by horizon in
minutes. Clearance is an independent drain clone at the horizon end with no
new offered arrivals, capped at 300 additional simulated seconds. Incomplete
clearance is reported as >300s with remaining count; scoring cost is 301 +
remaining people, not an observed time estimate.

Downstream zone occupancy is sampled each simulated second in configured exit,
walkway, assembly and amenity rectangles; record peak, person-minutes and
exposure exceeding configured capacity. Overlapping zones count independently,
and capacity zero is unknown. Transferred overload is the sum of positive
excess-person-minute differences relative to baseline; decreases elsewhere
do not cancel new overload. A zone may gain occupancy without exceeding capacity,
so the detailed table also reports peak and total exposure changes. Physical
queue spacing, directionality and full graph-based congestion are not modeled.

Objective: sum(w_k * (cost_k - min_k)/(max_k-min_k)) / sum(w_k) across
candidate scenarios, where equal values contribute zero. Negate throughput,
minimize other costs, and prefer baseline on exact ties. Default weights:
peak occupancy 1, queue 3, clearance 2, throughput 2, transfer 3, rejected
demand 3. These are operator-adjustable illustrative preferences, not validated
safety thresholds. No intervention is auto-selected or applied.

## Supabase decision record

Uses the existing public.interventions table and existing authenticated
owner INSERT policy. No new tables or grants. Server action validates input,
checks authenticated user ownership and the venue updated_at, then inserts
action_type=scenario_route_allocation with approval_status=proposed,
created_by from auth, venue_id, and action_parameters including:
operator_decision=confirmed, scope=local_simulation_only, application=requested,
client run/checkpoint IDs, tick, seed, layout revision, baseline/selected policy,
horizon, weights, scores and summarized metrics. run_id FK is null because
the browser run has no persisted simulation_runs row. The client-generated
decision UUID is reused for retries to avoid duplicate records.

The operational approval status stays proposed intentionally: current RLS does
not authorize approval/execution changes. The local confirmation is in
action_parameters and does not assert that a browser received the response,
or that a real intervention was approved or executed. Client-generated metrics
are unverified. If database insert fails the local policy is not changed.
If the browser closes after recording, the decision remains requested; no policy
is applied to a closed run. No real-world actuator is connected.

Read-only verification:
```sql
select id, venue_id, created_by, approval_status,
       action_parameters->>'operator_decision' as decision,
       action_parameters->>'policy' as policy, created_at
from public.interventions
where action_type = 'scenario_route_allocation'
order by created_at desc;
```

## Verification

Repository engine.ts and scenario.ts blob hashes matched local copies when
compiled with TypeScript 5.8.3 (a type-only Venue shim was used for standalone
compilation because dependencies are unavailable). Six equivalent Node 22
assertion tests passed: checkpoint continuation and isolation, common RNG/demand,
repeatable comparative metrics and ranking, no new arrivals during drain,
baseline tie and invalid horizon, and standalone default regression. The
committed Vitest tests are equivalent but not executed with repo dependencies.

From the repository root after installing dependencies and reading installed
Next.js docs per AGENTS.md:
```sh
npx vitest run lib/kinetic/experiments/scenario.test.ts
npx vitest run lib/kinetic/simulation/engine-connection.test.ts
npx tsc --noEmit
npm run build
npm run dev
```
Browser verification: confirm workers bundle/start; compare a two-exit venue,
cancel and rerun, replay at synchronized times, edit weights, close without
applying, confirm one alternative and check the Supabase row, resume and verify
future assignments only. Simulate failed writes, stale layout, second user
and reset. No live DB, full Next build or browser worker verification in the
connector environment. This is not a calibrated crowd-safety model.
