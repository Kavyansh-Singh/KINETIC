# KINETIC Studio

Open a project from /dashboard to edit its venue at /studio/[projectId]. The protected
server route loads the user's project from Supabase. The editor uses an isolated
Zustand store and a React Konva canvas loaded with SSR disabled.

## Model and interactions
- The existing venues.layout_json is canonical for the editor; old JSON zone records acquire defaults
  on parse. Existing JSON connections are preserved except when an endpoint is deleted. Relational zones/connections are not synchronized yet; see docs/database-integration.md.
- Coordinates are metres, top-left origin, +x right and +y down. Width/height are
  world-aligned footprint dimensions; quarter turns swap axes. Rendering alone
  converts world units to pixels. Snapping is 0.5 m; containment takes priority
  at a non-grid-aligned venue edge. Rotation is refused if the footprint cannot fit.
- Palette clicks insert an object near the centre. Select on canvas or via the
  object list. Drag to move, drag the bottom-right handle to resize, or edit
  numeric properties (commit on blur or Enter). Duplication creates an independent
  ID and no new topology edges. Object overlap is allowed; no collision engine.
- Undo/redo includes object properties and connections, retaining up to 100
  snapshots. Keyboard shortcuts: Ctrl/Cmd+S, Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z,
  Ctrl/Cmd+Y, Ctrl/Cmd+D, Delete/Backspace, Escape (outside form inputs).
- Object capacities, service and arrival rates (people/min), attraction weights
  and dwell seconds are illustrative, editable assumptions. Saved venue playback uses gate rates and obstacle geometry; see docs/engine-integration.md.

## Persistence
Autosave waits 850 ms after a committed edit. A single writer serializes snapshots;
manual Save uses the same writer. The authenticated server action validates the
venue and matches the owner, project ID and last known updated_at. RLS remains
required. A conflict is reported rather than overwriting a newer version. Failed
saves leave edits in memory; retry for transient errors. For version conflicts,
preserve any needed changes before reloading. Browser unload and link navigation
warn about unsaved changes; this is not durable offline storage.

## Verification
Geometry source was executed locally with Node 22 type stripping. The local Git
blob hash matched the repository source. Assertions passed for snapping, fitting,
movement, resizing, valid/impossible quarter turns and 1,000 deterministic
boundary cases. Full dependency-backed validation remains pending because the
repository and npm registry cannot be accessed from the execution environment.

After installing dependencies and reading the installed Next.js guides per AGENTS.md:
```sh
npm ci
npx vitest run lib/kinetic/editor/store.test.ts
npx tsc --noEmit
npm run lint
npm run build
npm run dev
```

Before starting the simulation module, verify:
- Blank/festival projects load, seven objects can be added and selected on mouse
  and touch, and dragging/resizing remains bounded at every viewport width.
- Every quarter turn has the correct footprint; wall handles can be selected
  through the object list. Verify numeric fields and visual grid.
- Delete removes linked connections; undo restores them; redo reapplies deletion.
  Duplicate has an independent ID, properties and geometry.
- Autosave and Save persist after refresh; rapid changes during an in-flight
  request persist the newest snapshot. Failed requests and two-tab conflicts
  display errors and do not silently overwrite; retry a transient failure.
- A second user cannot load or save another user's project. Dashboard thumbnails
  reflect saved edits. Test narrow mobile and desktop viewports.
- Simulate opens saved-venue playback after saving. Verify live agents; no fabricated telemetry or AI predictions.

Do not treat geometry-only verification as a browser or database integration pass.
