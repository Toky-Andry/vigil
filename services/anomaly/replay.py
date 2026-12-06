"""Generate seeded measurements and run the Vigil Python detectors for the offline replay."""

import asyncio
from datetime import datetime, timedelta, timezone
import json
import math
import random
import uuid

import httpx

import anomaly_service as detector


SCENARIOS = [
    ("cpu", 370),
    ("memory", 370),
    ("disk", 670),
    ("memory_leak", 600),
    ("disk_drift", 600),
    ("noise", 300),
    ("diurnal", 1200),
    ("agent_offline", 90),
]
METRIC = {"cpu": "cpu_pct", "memory": "ram_pct", "disk": "disk_pct"}
EPOCH = datetime(2026, 1, 1, tzinfo=timezone.utc)
SEEDS = (41, 42, 43)


def time_at(second):
    return (EPOCH + timedelta(seconds=second)).isoformat()


async def main():
    schedule = []
    start = 0
    for scenario, duration in SCENARIOS:
        schedule.append((scenario, start, start + duration))
        start += duration + 180

    servers = [str(uuid.uuid5(uuid.NAMESPACE_DNS, f"vigil-replay-{seed}")) for seed in SEEDS]
    generators = [random.Random(seed) for seed in SEEDS]
    ticks = []
    warmup = max(120, detector.WARMUP_POINTS, detector.IF_MIN_POINTS)
    # Capture exactly the incident transitions the service would send over HTTP.
    def capture(request):
        tick["events"].append({"open": request.url.path.endswith("/anomalies"), **json.loads(request.content)})
        return httpx.Response(200, json={"ok": True})

    async with httpx.AsyncClient(transport=httpx.MockTransport(capture)) as client:
        for second in range(-10 * warmup, start, 10):
            tick = {"time": time_at(second), "samples": [], "events": []}
            scenario = next((name for name, a, b in schedule if a <= second <= b), None)
            scenario_start = next((a for name, a, b in schedule if name == scenario), None)
            tick_index = 0 if scenario_start is None else (second - scenario_start) // 10
            if second == 0:
                for state in detector.states.values():
                    detector.fit_iforest(state)
            for server, rng in zip(servers, generators):
                if scenario == "agent_offline" and second > schedule[-1][1]:
                    continue
                row = {
                    "server_id": server, "ts": tick["time"],
                    "cpu_pct": rng.uniform(9, 24), "ram_pct": rng.uniform(63, 67),
                    "disk_pct": rng.uniform(39, 39.2), "load1": rng.uniform(0.1, 0.6),
                    "net_rx_bps": rng.randint(1000, 4000), "net_tx_bps": rng.randint(300, 1500),
                }
                if scenario in METRIC:
                    row[METRIC[scenario]] = rng.uniform(94, 98)
                elif scenario == "memory_leak":
                    row["ram_pct"] = min(99, 63 + 0.5 * tick_index)
                elif scenario == "disk_drift":
                    row["disk_pct"] = min(99, 39.2 + 0.3 * tick_index)
                elif scenario == "diurnal":
                    phase = 2 * math.pi * (second % 86400) / 86400
                    row["cpu_pct"] = max(5, 16 + 12 * math.sin(phase))
                    row["ram_pct"] = max(40, 65 + 8 * math.sin(phase + 1))
                # "noise" leaves everything in its normal band
                await detector.process_row(client, row, detect=second >= 0)
                tick["samples"].append(row)
            ticks.append(tick)
    print(json.dumps({
        "seeds": SEEDS, "warmup": warmup, "servers": servers,
        "windows": [{"scenario": name, "start": time_at(a), "end": time_at(b)} for name, a, b in schedule],
        "ticks": ticks,
    }))


if __name__ == "__main__":
    asyncio.run(main())
