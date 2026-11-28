"""Seeded world generator for Lumen Bay.

Builds one shared world (people, couriers, stations, businesses) from a fixed
seed, then draws each case's datasets from it. Background rows are realistic
filler; clue rows are planted on top so the story, data and grading agree.

Usage:
    python tools/generator/generate.py            # all cases
    python tools/generator/generate.py case-01    # one case

Stdlib only, so it runs anywhere Python 3.10+ does.
"""

from __future__ import annotations

import csv
import random
import sys
from dataclasses import dataclass
from datetime import datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CASES = ROOT / "cases"

FMT = "%Y-%m-%d %H:%M:%S"

FIRST = [
    "Ada", "Bram", "Cass", "Dex", "Eli", "Fen", "Gia", "Hux", "Ines", "Jax",
    "Kira", "Lio", "Mae", "Nico", "Oona", "Pax", "Quin", "Rhea", "Sol", "Tam",
    "Uma", "Vik", "Wynn", "Xan", "Yara", "Zed", "Ari", "Bex", "Cy", "Dara",
]
LAST = [
    "Okoye", "Marsh", "Vance", "Ito", "Reyes", "Kowal", "Nakamura", "Diaz",
    "Brandt", "Achebe", "Lindqvist", "Moreau", "Park", "Quint", "Sallow",
    "Teague", "Umber", "Voss", "Whitlock", "Yuen",
]
BUSINESSES = [
    "Kessler Optics", "Ozu Pharmacy", "Blue Lantern Tea", "Vantablack Tattoo",
    "Circuit & Sons", "Rain Market Co-op", "Glasswater Clinic", "Spoke Street Cycles",
    "Mercer Legal", "Nine Moons Bakery", "Halogen Records", "Ferro Hardware",
    "Pale Fern Florist", "Arclight Studio", "Kettle Bridge Books", "Low Tide Diner",
]
DISHES = [
    "Midnight Tonkotsu", "Neon Shoyu", "Chili Oil Dan Dan", "Miso Static",
    "Ghost Pepper Tantan", "Wet Street Udon", "Black Garlic Ramen",
]

# Game "now": Mags walks in on the night of 2026-11-26. Wren vanished two nights before.
WEEK_START = datetime(2026, 11, 17, 6, 0)
WREN_LAST_TAP = datetime(2026, 11, 24, 23, 47, 0)
TODAY = datetime(2026, 11, 26)


@dataclass
class Station:
    code: str
    name: str
    district: str


STATIONS = [
    Station("ST-01", "Lantern Row", "Old Quarter"),
    Station("ST-02", "Spoke Street", "Courier Row"),
    Station("ST-03", "Central Exchange", "Central"),
    Station("ST-04", "Market Steps", "Market Steps"),
    Station("ST-05", "Spire Gate", "Uptown"),
    Station("ST-06", "Precinct Plaza", "Precinct 9"),
    Station("ST-07", "Glasswater", "Old Quarter"),
    Station("ST-08", "Overpass", "Central"),
    Station("ST-09", "Dockside Terminal", "Dockside"),
    Station("ST-10", "Deep Line", "The Undercity"),
    Station("ST-11", "Kettle Bridge", "Market Steps"),
    Station("ST-12", "Halcyon Heights", "Uptown"),
]


def write_csv(path: Path, header: list[str], rows: list[list]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="") as f:
        w = csv.writer(f)
        w.writerow(header)
        for r in rows:
            w.writerow(["" if v is None else (v.strftime(FMT) if isinstance(v, datetime) else v) for v in r])
    print(f"  wrote {path.relative_to(ROOT)} ({len(rows)} rows)")


def rand_time(rng: random.Random, start: datetime, end: datetime) -> datetime:
    span = int((end - start).total_seconds())
    return start + timedelta(seconds=rng.randrange(span))


class World:
    """The shared Lumen Bay world. Later cases draw from the same instance."""

    def __init__(self, seed: int) -> None:
        self.rng = random.Random(seed)
        self.couriers = self._couriers()

    def _couriers(self) -> list[dict]:
        rng = self.rng
        # Fixed cast first; IDs and cards are referenced by story and clue manifest.
        fixed = [
            {"courier_id": "C-1182", "name": "Wren Sato", "transit_card_id": "TC-40027731", "status": "active"},
            {"courier_id": "C-0219", "name": "Bram Okoye", "transit_card_id": "TC-19287731", "status": "retired"},
            {"courier_id": "C-0457", "name": "Dex Morrow", "transit_card_id": "TC-55102246", "status": "active"},
        ]
        used_ids = {c["courier_id"] for c in fixed}
        used_names = {c["name"] for c in fixed}
        out = list(fixed)
        while len(out) < 60:
            cid = f"C-{rng.randrange(100, 2000):04d}"
            name = f"{rng.choice(FIRST)} {rng.choice(LAST)}"
            if cid in used_ids or name in used_names:
                continue
            card = f"TC-{rng.randrange(10_000_000, 99_999_999)}"
            if card.endswith("7731"):
                continue  # only the two planted cards may end in 7731
            status = rng.choices(["active", "retired", "suspended"], weights=[44, 6, 3])[0]
            used_ids.add(cid)
            used_names.add(name)
            out.append({"courier_id": cid, "name": name, "transit_card_id": card, "status": status})
        rng.shuffle(out)
        return out


def case_01(world: World) -> None:
    rng = random.Random(1182)  # per-case seed, also stored in case.yaml
    out = CASES / "case-01-the-last-stop" / "data"
    couriers = world.couriers

    # couriers.csv
    write_csv(out / "couriers.csv", ["courier_id", "name", "transit_card_id", "status"],
              [[c["courier_id"], c["name"], c["transit_card_id"], c["status"]] for c in couriers])

    # deliveries.csv: background noise for active couriers, plus Wren's and Dex's planted rows.
    deliveries: list[list] = []
    active = [c for c in couriers if c["status"] == "active" and c["courier_id"] not in ("C-1182", "C-0457")]
    for c in active:
        for _ in range(rng.randrange(14, 30)):
            pickup = rand_time(rng, WEEK_START, datetime(2026, 11, 26, 18, 0))
            drop = pickup + timedelta(minutes=rng.randrange(12, 75))
            deliveries.append([c["courier_id"], pickup, drop, rng.choice(BUSINESSES)])
    # Wren: steady runs all week, nothing after her last drop on the 24th.
    for _ in range(22):
        pickup = rand_time(rng, WEEK_START, datetime(2026, 11, 24, 20, 0))
        drop = pickup + timedelta(minutes=rng.randrange(15, 60))
        deliveries.append(["C-1182", pickup, drop, rng.choice([b for b in BUSINESSES if b != "Kessler Optics"])])
    # Planted: Wren's last delivery has no recipient listed.
    deliveries.append(["C-1182", datetime(2026, 11, 24, 22, 41, 0), datetime(2026, 11, 24, 23, 38, 0), None])
    # Dex: a handful of runs, exactly one to Kessler Optics (side errand).
    for _ in range(12):
        pickup = rand_time(rng, WEEK_START, datetime(2026, 11, 26, 12, 0))
        deliveries.append(["C-0457", pickup, pickup + timedelta(minutes=rng.randrange(15, 50)),
                           rng.choice([b for b in BUSINESSES if b != "Kessler Optics"])])
    deliveries.append(["C-0457", datetime(2026, 11, 25, 14, 5, 0), datetime(2026, 11, 25, 14, 52, 0), "Kessler Optics"])
    deliveries.sort(key=lambda r: r[1])
    write_csv(out / "deliveries.csv", ["delivery_id", "courier_id", "pickup_time", "dropoff_time", "recipient"],
              [[f"D-{10000 + i}", *r] for i, r in enumerate(deliveries)])

    # kiosk_status.csv: 40 turnstiles; 7 broken. A 'degraded' one reported earlier traps
    # players who sort before filtering.
    statuses = []
    broken_ids = {"TS-04", "TS-09", "TS-17", "TS-23", "TS-28", "TS-31", "TS-38"}
    for n in range(1, 41):
        tid = f"TS-{n:02d}"
        if tid == "TS-23":
            statuses.append([tid, "broken", datetime(2026, 11, 26, 5, 12, 0)])
        elif tid in broken_ids:
            statuses.append([tid, "broken", rand_time(rng, datetime(2026, 11, 26, 6, 0), datetime(2026, 11, 26, 21, 0))])
        elif tid in ("TS-02", "TS-14"):
            statuses.append([tid, "degraded", rand_time(rng, datetime(2026, 11, 26, 1, 0), datetime(2026, 11, 26, 4, 0))])
        else:
            statuses.append([tid, "ok", rand_time(rng, datetime(2026, 11, 26, 0, 0), datetime(2026, 11, 26, 22, 0))])
    write_csv(out / "kiosk_status.csv", ["turnstile_id", "status", "reported_at"], statuses)

    # transit_taps.csv
    taps: list[list] = []
    cards = [c["transit_card_id"] for c in couriers if c["courier_id"] not in ("C-1182", "C-0219")]
    cards += [f"TC-{rng.randrange(10_000_000, 99_999_999)}" for _ in range(120)]  # citizens
    cards = [c for c in cards if not c.endswith("7731")]
    for _ in range(4200):
        t = rand_time(rng, WEEK_START, datetime(2026, 11, 26, 20, 0))
        taps.append([rng.choice(cards), rng.choice(STATIONS).code, t, rng.choice(["entry", "exit"])])
    # Planted: Wren's week. ST-09 five times, always late at night; last tap 23:47 on the 24th.
    wren = "TC-40027731"
    for d, hh, mm in [(18, 23, 12), (19, 0, 34), (21, 22, 58), (23, 23, 31)]:
        day = datetime(2026, 11, d, hh, mm, 0) + (timedelta(days=1) if hh == 0 else timedelta())
        taps.append([wren, "ST-09", day, "exit"])
    taps.append([wren, "ST-09", WREN_LAST_TAP, "exit"])
    for code, n in [("ST-02", 3), ("ST-03", 3), ("ST-04", 2), ("ST-01", 2), ("ST-11", 2), ("ST-07", 1)]:
        for _ in range(n):
            t = rand_time(rng, datetime(2026, 11, 17, 8, 0), datetime(2026, 11, 24, 19, 0))
            taps.append([wren, code, t, rng.choice(["entry", "exit"])])
    # Planted decoy: the retired courier's card ends in 7731 too, and goes somewhere else.
    for code, t in [("ST-05", datetime(2026, 11, 20, 10, 15)), ("ST-12", datetime(2026, 11, 25, 9, 40))]:
        taps.append(["TC-19287731", code, t, "entry"])
    taps.sort(key=lambda r: r[2])
    write_csv(out / "transit_taps.csv", ["tap_id", "card_id", "station_code", "tap_time", "direction"],
              [[f"T-{100000 + i}", *r] for i, r in enumerate(taps)])

    # stations.csv
    write_csv(out / "stations.csv", ["station_code", "name", "district"],
              [[s.code, s.name, s.district] for s in STATIONS])

    # orders.csv (Tully's errand): Midnight Tonkotsu is the clear winner.
    weights = [9, 6, 5, 4, 3, 3, 2]
    orders = []
    for i in range(320):
        dish = rng.choices(DISHES, weights=weights)[0]
        orders.append([f"O-{5000 + i}", dish, rand_time(rng, WEEK_START, datetime(2026, 11, 26, 22, 0))])
    orders.sort(key=lambda r: r[2])
    write_csv(out / "orders.csv", ["order_id", "dish", "ordered_at"], orders)

    # drop_log.csv: Dockside drops. H. Vale appears on Wren's Dockside nights; the closest drop
    # to her last tap (23:52 on the 24th) is the finale answer.
    piers = ["Pier 2, Bay 1", "Pier 4, Bay 9", "Pier 6, Bay 3", "Warehouse 11", "Crane Yard"]
    others = ["K. Marlow", "Rook Salvage", "Tidewater Freight", "J. Ostrova", "Black Buoy Imports"]
    drops = []
    for _ in range(36):
        t = rand_time(rng, WEEK_START, datetime(2026, 11, 26, 4, 0))
        if datetime(2026, 11, 24, 22, 0) <= t <= datetime(2026, 11, 25, 2, 0):
            continue  # keep the finale window hand-authored
        drops.append([rng.choice(others), t, rng.choice(piers)])
    for d, hh, mm in [(18, 23, 20), (20, 0, 41), (21, 23, 9), (23, 23, 40)]:
        drops.append(["H. Vale, Halcyon", datetime(2026, 11, d, hh, mm, 0), "Pier 4, Bay 9"])
    drops += [
        ["K. Marlow", datetime(2026, 11, 24, 22, 5, 0), "Crane Yard"],
        ["H. Vale, Halcyon", datetime(2026, 11, 24, 23, 52, 0), "Pier 4, Bay 9"],
        ["Rook Salvage", datetime(2026, 11, 25, 1, 10, 0), "Warehouse 11"],
    ]
    drops.sort(key=lambda r: r[1])
    write_csv(out / "drop_log.csv", ["drop_id", "recipient", "drop_time", "location"],
              [[f"DR-{300 + i}", *r] for i, r in enumerate(drops)])


GENERATORS = {"case-01": case_01}


def main() -> None:
    world = World(seed=20261126)
    wanted = sys.argv[1:] or list(GENERATORS)
    for key in wanted:
        print(f"Generating {key}")
        GENERATORS[key](world)


if __name__ == "__main__":
    main()
