"""Create reproducible multi-run synthetic telemetry for local model training.

The generated CSV mirrors the export contract of the KINETIC simulation. It is
explicitly synthetic and is not the ShanghaiTech image dataset.
"""
from pathlib import Path
import numpy as np
import pandas as pd

def main():
    rows = []
    for run in range(24):
        rng = np.random.default_rng(1000 + run)
        zone_base = rng.uniform(20, 100, size=4)
        previous = zone_base.copy()
        for minute in range(180):
            arrivals = np.maximum(0, rng.normal(4.0 + 1.8*np.sin(minute/18), 1.2, 4))
            departures = np.maximum(0, rng.normal(3.1, .8, 4))
            occupancy = np.maximum(0, previous + arrivals - departures + rng.normal(0, 1.2, 4))
            for z in range(4):
                others = [i for i in range(4) if i != z]
                rows.append({"run_id": f"synthetic-{run:02d}", "timestamp": minute,
                    "zone_id": f"zone-{z+1}", "occupancy": occupancy[z],
                    "inflow": arrivals[z], "outflow": departures[z],
                    "area_m2": [900, 1200, 650, 800][z],
                    "queue_length": max(0, arrivals[z]*1.7-departures[z]),
                    "avg_speed": max(.15, rng.normal(1.15 - occupancy[z]/500, .12)),
                    "neighbor_occupancy": occupancy[others].sum(),
                    "neighbor_area_m2": sum([900,1200,650,800][i] for i in others),
                    "neighbor_inflow": arrivals[others].sum()})
            previous = occupancy
    target = Path(__file__).parent / "data" / "simulation_telemetry.csv"
    target.parent.mkdir(parents=True, exist_ok=True)
    pd.DataFrame(rows).to_csv(target, index=False)
    print(f"Wrote {len(rows)} rows across 24 independent synthetic runs to {target}")

if __name__ == "__main__":
    main()
