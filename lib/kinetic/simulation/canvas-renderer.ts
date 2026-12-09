import type { Venue, ZoneKind } from "../venue";
import type { DensityHeatmap } from "../analytics/types";
import type { PlaybackSnapshot } from "./playback";

export interface RenderOptions { trails: boolean; heatmap: boolean; paths: boolean }
const colors: Record<ZoneKind, string> = {
  entry: "#22d3ee", exit: "#34d399", stage: "#a78bfa", walkway: "#64748b",
  amenity: "#fbbf24", assembly: "#60a5fa", "food-stall": "#fbbf24", wall: "#94a3b8",
  seating: "#60a5fa", washroom: "#f472b6",
};
const TRAIL_LENGTH = 24;
const MAX_TRAILS = 2000;
const MAX_PATHS = 200;
const MAX_PATH_POINTS = 256;
interface Trail { points: Float32Array; next: number; count: number }

export class CanvasRenderer {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly background = document.createElement("canvas");
  private readonly density = document.createElement("canvas");
  private readonly backgroundCtx: CanvasRenderingContext2D;
  private readonly densityCtx: CanvasRenderingContext2D;
  private scale = 1;
  private left = 0;
  private top = 0;
  private heatmap: DensityHeatmap | null = null;
  private trails = new Map<string, Trail>();
  private trailTime = -Infinity;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly venue: Venue) {
    const ctx = canvas.getContext("2d", { alpha: false });
    const background = this.background.getContext("2d", { alpha: false });
    const density = this.density.getContext("2d");
    if (!ctx || !background || !density) throw new Error("Canvas 2D unavailable");
    this.ctx = ctx;
    this.backgroundCtx = background;
    this.densityCtx = density;
  }

  resize(cssWidth: number, cssHeight: number, devicePixelRatio: number) {
    const dpr = Math.min(2, Math.max(1, devicePixelRatio));
    const width = Math.max(1, Math.round(cssWidth * dpr));
    const height = Math.max(1, Math.round(cssHeight * dpr));
    if (width === this.canvas.width && height === this.canvas.height && this.background.width === width && this.background.height === height && this.initialized) return;
    this.initialized = true;
    for (const c of [this.canvas, this.background, this.density]) {
      c.width = width;
      c.height = height;
    }
    const pad = Math.min(16 * dpr, width / 8, height / 8);
    this.scale = Math.min((width - 2 * pad) / this.venue.widthMeters, (height - 2 * pad) / this.venue.heightMeters);
    this.left = (width - this.venue.widthMeters * this.scale) / 2;
    this.top = (height - this.venue.heightMeters * this.scale) / 2;
    this.drawBackground();
    this.heatmap = null;
  }
  private initialized = false;

  private world(ctx: CanvasRenderingContext2D) {
    ctx.setTransform(this.scale, 0, 0, this.scale, this.left, this.top);
  }
  private clip(ctx: CanvasRenderingContext2D) {
    ctx.beginPath();
    ctx.rect(0, 0, this.venue.widthMeters, this.venue.heightMeters);
    ctx.clip();
  }
  private drawBackground() {
    const ctx = this.backgroundCtx;
    const v = this.venue;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#080d16";
    ctx.fillRect(0, 0, this.background.width, this.background.height);
    ctx.save();
    this.world(ctx);
    this.clip(ctx);
    ctx.fillStyle = "#111e2d";
    ctx.fillRect(0, 0, v.widthMeters, v.heightMeters);
    const grid = Math.max(5, Math.ceil(Math.max(v.widthMeters, v.heightMeters) / 200 / 5) * 5);
    ctx.beginPath();
    for (let x = grid; x < v.widthMeters; x += grid) { ctx.moveTo(x, 0); ctx.lineTo(x, v.heightMeters); }
    for (let y = grid; y < v.heightMeters; y += grid) { ctx.moveTo(0, y); ctx.lineTo(v.widthMeters, y); }
    ctx.strokeStyle = "#24354a";
    ctx.lineWidth = 1 / this.scale;
    ctx.stroke();
    const zones = new Map(v.zones.map(z => [z.id, z]));
    ctx.beginPath();
    for (const edge of v.connections) {
      const a = zones.get(edge.fromZoneId), b = zones.get(edge.toZoneId);
      if (!a || !b) continue;
      ctx.moveTo(a.position.x + a.widthMeters / 2, a.position.y + a.heightMeters / 2);
      ctx.lineTo(b.position.x + b.widthMeters / 2, b.position.y + b.heightMeters / 2);
    }
    ctx.strokeStyle = "#64748b";
    ctx.setLineDash([4 / this.scale, 4 / this.scale]);
    ctx.stroke();
    ctx.setLineDash([]);
    for (const z of v.zones) {
      ctx.fillStyle = colors[z.kind];
      ctx.globalAlpha = z.kind === "wall" ? 0.8 : 0.2;
      ctx.fillRect(z.position.x, z.position.y, z.widthMeters, z.heightMeters);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = colors[z.kind];
      ctx.strokeRect(z.position.x, z.position.y, z.widthMeters, z.heightMeters);
      if (z.heightMeters * this.scale >= 14 && z.widthMeters * this.scale >= 30) {
        ctx.fillStyle = "#e2e8f0";
        ctx.font = (11 / this.scale) + "px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(z.name, z.position.x + z.widthMeters / 2, z.position.y + z.heightMeters / 2, Math.max(0, z.widthMeters - 2 / this.scale));
      }
    }
    ctx.strokeStyle = "#64748b";
    ctx.strokeRect(0, 0, v.widthMeters, v.heightMeters);
    ctx.restore();
  }

  private drawDensity(map: DensityHeatmap | null) {
    if (map === this.heatmap) return;
    this.heatmap = map;
    const ctx = this.densityCtx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.density.width, this.density.height);
    if (!map || !Number.isFinite(map.cellSizeMeters) || map.cellSizeMeters <= 0) return;
    ctx.save();
    this.world(ctx);
    this.clip(ctx);
    const size = map.cellSizeMeters;
    for (const cell of map.cells) {
      const value = cell.meanPeoplePerSquareMeter;
      if (!Number.isFinite(value) || value <= 0 || cell.column < 0 || cell.row < 0 || cell.column >= map.columns || cell.row >= map.rows) continue;
      const fraction = Math.min(1, value / 4);
      // Fixed visualization scale, not safety thresholds.
      ctx.fillStyle = "hsla(" + (200 - 200 * fraction) + ", 95%, 55%, " + (0.18 + fraction * 0.55) + ")";
      ctx.fillRect(map.origin.x + cell.column * size, map.origin.y + cell.row * size, size, size);
    }
    ctx.restore();
  }

  clearHistory() { this.trails.clear(); this.trailTime = -Infinity; }

  private recordTrails(frame: PlaybackSnapshot) {
    if (frame.elapsedSeconds < this.trailTime) this.clearHistory();
    if (frame.elapsedSeconds - this.trailTime < 0.15) return;
    this.trailTime = frame.elapsedSeconds;
    const present = new Set<string>();
    for (const p of frame.pedestrians) {
      if (p.status !== "active" || !Number.isFinite(p.position.x) || !Number.isFinite(p.position.y)) continue;
      present.add(p.id);
      let trail = this.trails.get(p.id);
      if (!trail) {
        if (this.trails.size >= MAX_TRAILS) continue;
        trail = { points: new Float32Array(TRAIL_LENGTH * 2), next: 0, count: 0 };
        this.trails.set(p.id, trail);
      }
      trail.points[trail.next * 2] = p.position.x;
      trail.points[trail.next * 2 + 1] = p.position.y;
      trail.next = (trail.next + 1) % TRAIL_LENGTH;
      trail.count = Math.min(TRAIL_LENGTH, trail.count + 1);
    }
    for (const id of this.trails.keys()) if (!present.has(id)) this.trails.delete(id);
  }

  draw(frame: PlaybackSnapshot | null, options: RenderOptions) {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.background, 0, 0);
    if (!frame) return;
    if (options.heatmap) {
      this.drawDensity(frame.heatmap);
      ctx.drawImage(this.density, 0, 0);
    }
    ctx.save();
    this.world(ctx);
    this.clip(ctx);
    if (options.trails) {
      this.recordTrails(frame);
      ctx.beginPath();
      for (const trail of this.trails.values()) {
        const start = (trail.next - trail.count + TRAIL_LENGTH) % TRAIL_LENGTH;
        for (let i = 0; i < trail.count; i++) {
          const index = ((start + i) % TRAIL_LENGTH) * 2;
          if (i === 0) ctx.moveTo(trail.points[index], trail.points[index + 1]);
          else ctx.lineTo(trail.points[index], trail.points[index + 1]);
        }
      }
      ctx.strokeStyle = "rgba(103,232,249,0.35)";
      ctx.lineWidth = 1 / this.scale;
      ctx.stroke();
    }
    if (options.paths && frame.navigationPaths) {
      ctx.beginPath();
      for (let i = 0; i < Math.min(MAX_PATHS, frame.navigationPaths.length); i++) {
        const points = frame.navigationPaths[i].points;
        for (let j = 0; j < Math.min(MAX_PATH_POINTS, points.length); j++) {
          if (j === 0) ctx.moveTo(points[j].x, points[j].y);
          else ctx.lineTo(points[j].x, points[j].y);
        }
      }
      ctx.strokeStyle = "rgba(250,204,21,0.65)";
      ctx.lineWidth = 1 / this.scale;
      ctx.setLineDash([3 / this.scale, 3 / this.scale]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // All active pedestrians rendered in one batched path, no per-agent React nodes.
    ctx.beginPath();
    for (const p of frame.pedestrians) {
      if (p.status !== "active" || !Number.isFinite(p.position.x) || !Number.isFinite(p.position.y) || !Number.isFinite(p.radiusMeters) || p.radiusMeters <= 0) continue;
      const r = Math.max(p.radiusMeters, 1.5 / this.scale);
      ctx.moveTo(p.position.x + r, p.position.y);
      ctx.arc(p.position.x, p.position.y, r, 0, Math.PI * 2);
    }
    ctx.fillStyle = "#67e8f9";
    ctx.fill();
    ctx.restore();
  }
}
