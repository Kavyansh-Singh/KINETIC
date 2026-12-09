import { W, H, obstacles, zones, gates } from './engine.js';
export function render(canvas, e, heat) { const c = canvas.getContext('2d'); c.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0); c.fillStyle = '#101b29'; c.fillRect(0, 0, W, H); for (const z of zones) {
    c.strokeStyle = '#40536a';
    c.lineWidth = .08;
    c.strokeRect(z.x, z.y, z.w, z.h);
    c.fillStyle = '#aabbd0';
    c.font = '1px sans-serif';
    c.fillText(z.name, z.x + .7, 1.5);
} if (heat) {
    const bins = new Map();
    for (const a of e.agents) {
        const k = `${Math.floor(a.p.x / 2)},${Math.floor(a.p.y / 2)}`;
        bins.set(k, (bins.get(k) ?? 0) + 1);
    }
    for (const [k, n] of bins) {
        const [x, y] = k.split(',').map(Number);
        c.fillStyle = `rgba(255,${Math.max(0, 190 - n * 20)},40,${Math.min(.85, n * .12)})`;
        c.fillRect(x * 2, y * 2, 2, 2);
    }
} for (const o of obstacles) {
    c.fillStyle = '#45566b';
    c.fillRect(o.x, o.y, o.w, o.h);
} for (const g of gates) {
    c.fillStyle = '#38d99a';
    c.fillRect(59, g.y - 1, 1, 2);
} for (const a of e.agents) {
    c.fillStyle = a.queued ? '#ffb65c' : '#72c8ff';
    c.beginPath();
    c.arc(a.p.x, a.p.y, .24, 0, Math.PI * 2);
    c.fill();
} }
