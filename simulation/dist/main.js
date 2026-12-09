import { Engine, defaults, DT } from './engine.js';
import { render } from './render.js';
const el = (id) => document.getElementById(id);
const num = (id) => Number(el(id).value);
let e = new Engine(), running = false, last = performance.now(), acc = 0;
const canvas = el('venue');
function reset() { e = new Engine({ ...defaults, seed: num('seed'), arrivalRate: num('arrival'), maxCrowd: num('crowd'), gateRates: [num('gate1'), num('gate2')], speed: num('walk') }); acc = 0; last = performance.now(); }
el('play').onclick = () => { running = true; last = performance.now(); };
el('pause').onclick = () => { running = false; };
el('reset').onclick = () => { running = false; reset(); };
function frame(now) { if (running) {
    acc += Math.min(.25, (now - last) / 1000) * num('speed');
    while (acc >= DT) {
        e.step();
        acc -= DT;
    }
} last = now; render(canvas, e, el('heat').checked); const m = e.metrics(); el('metrics').textContent = `Time ${m.time.toFixed(1)} s | Present ${m.occupancy} | Arrivals ${m.arrivals} | Departures ${m.departures} | Mean speed ${m.averageSpeed.toFixed(2)} m/s | Queues ${m.queues.join(' / ')} | Gate departures ${m.gateDepartures.join(' / ')}`; el('zones').textContent = m.zones.map(z => `${z.name}: ${z.occupancy} people · ${z.density.toFixed(3)} people/m²`).join('\n'); requestAnimationFrame(frame); }
reset();
requestAnimationFrame(frame);
