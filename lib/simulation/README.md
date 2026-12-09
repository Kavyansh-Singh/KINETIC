# KINETIC pedestrian engine

The `/simulation` route renders an agent-based college festival venue.

`engine.ts` advances at a fixed 100ms step, independently from the Canvas in `render.ts`. Seeded spawning, waypoints, A* routing, obstacle collision checks, local separation, gate FIFO queues, and throughput accounting are implemented. All displayed metrics are computed from the simulation agents. Changes to crowd inputs take effect on Reset.

To run: `npm install && npm run dev`, then visit `/simulation`.

The four standalone Node tests passed prior to integration. The Next.js dashboard has not been verified in a browser.
