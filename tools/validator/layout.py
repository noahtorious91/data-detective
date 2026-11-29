"""Scene layout checks: every object on its own, then the arrangement as a whole.

Each object is checked against the prop catalog (cases/_world/props.yaml): it exists, it suits
the scene's template, its size is plausible, it sits where that kind of thing goes (floor, wall,
ceiling, a building facade...) and it's inside the scene.

The arrangement is checked for: overlaps in the same plane, wall things hidden behind furniture,
anything blocking an exit or the station's tunnel mouth, people standing inside furniture,
ambiguous overlapping click targets, unreachable hotspots, spawn points, sign text that doesn't
fit, enough objects for the scene's width, and no long empty stretches.

Geometry mirrors the renderer (src/scene/backdrops.ts): the back wall meets the floor at
walkable.y_min - 30, interiors have a ceiling band to y=70, stations to y=90 plus a signage band
at y=170..234 and a tunnel mouth at x = 0.42 * width (420 wide) from y=300 to the floor.
"""

from __future__ import annotations

from dataclasses import dataclass

VH = 1080
CEILING = {"interior": 70, "station": 90}
SIGNAGE = (170, 234)  # station signage band
STAND_BEHIND = {"counter", "desk", "stools"}  # furniture a person can stand behind
# (front, back) pairs that may overlap: the first stands in front of the second
IN_FRONT_OF = {("stools", "counter")}


@dataclass
class Obj:
    id: str
    prop: str | None
    x: float
    y: float
    w: float
    h: float
    kind: str  # hotspot | decor | npc | exit
    front: bool = False
    label: str | None = None

    @property
    def right(self):
        return self.x + self.w

    @property
    def bottom(self):
        return self.y + self.h

    @property
    def area(self):
        return max(1.0, self.w * self.h)


def overlap(a: Obj, b: Obj, pad: float = 0) -> float:
    w = min(a.right + pad, b.right + pad) - max(a.x - pad, b.x - pad)
    h = min(a.bottom + pad, b.bottom + pad) - max(a.y - pad, b.y - pad)
    return max(0.0, w) * max(0.0, h)


def x_overlap(a: Obj, b: Obj) -> float:
    return max(0.0, min(a.right, b.right) - max(a.x, b.x))


def objects(scene: dict) -> list[Obj]:
    out = []
    for h in scene.get("hotspots", []):
        out.append(Obj(h["id"], h.get("prop"), h["x"], h["y"], h["w"], h["h"], "npc" if h["kind"] == "npc" else "exit" if h["kind"] == "exit" else "hotspot", label=h.get("label")))
    for i, d in enumerate(scene.get("decor", [])):
        # decor with a look line is clickable in the game, so it's checked like a hotspot
        kind = "hotspot" if d.get("look") else "decor"
        out.append(Obj(d.get("id", f"decor[{i}] {d['prop']}"), d["prop"], d["x"], d["y"], d["w"], d["h"], kind, front=bool(d.get("front")), label=d.get("label")))
    return out


def check_scene(scene: dict, catalog: dict, r, art_shapes: dict[str, float] | None = None) -> None:
    sid = scene["id"]
    tpl = scene.get("template", "street")
    W = scene["width"]
    walk = scene["walkable"]
    floor_top = walk["y_min"] - 30
    floor_lo = floor_top - 6  # the floor line, with a little tolerance
    floor_hi = walk["y_min"] + 6  # back-plane objects end before the walk lane starts
    ceil = CEILING.get(tpl)
    objs = objects(scene)
    props = [o for o in objs if o.kind in ("hotspot", "decor")]
    place = {o.id: catalog.get(o.prop or "", {}).get("place") for o in props}
    facades = [o for o in props if place[o.id] == "facade"]
    poles = [o for o in props if o.prop == "pole"]
    tunnel = Obj("tunnel mouth", None, W * 0.42, 300, 420, floor_top - 300, "reserved") if tpl == "station" else None

    def where(o: Obj) -> str:
        return f"scene {sid}: {o.id} ({o.prop})"

    # ---------------------------------------------------------------- each object
    for o in objs:
        r.check(o.x >= 0 and o.right <= W and o.y >= 0 and o.bottom <= VH + 40, f"scene {sid}: {o.id} is outside the scene")
    for i, d in enumerate(scene.get("decor", [])):
        if d.get("look"):
            r.check(bool(d.get("name")), f"scene {sid}: decor[{i}] has a look line but no name")
    for o in props:
        if not o.prop:
            r.err(f"scene {sid}: {o.id} has no prop, so it draws as a placeholder box")
            continue
        spec = catalog.get(o.prop)
        if not spec:
            r.err(f"{where(o)}: not in the prop catalog")
            continue
        r.ok()
        r.check(tpl in spec["templates"], f"{where(o)}: doesn't belong in a {tpl} scene")
        (wmin, wmax), (hmin, hmax) = spec["w"], spec["h"]
        r.check(wmin <= o.w <= wmax and hmin <= o.h <= hmax, f"{where(o)}: size {o.w}x{o.h} is outside {wmin}-{wmax} x {hmin}-{hmax}")
        p = spec["place"]
        shape = (art_shapes or {}).get(o.prop)
        if shape and p in ("floor", "wall", "mounted"):
            # generated art is drawn at its own shape inside the box, so a box of another shape
            # leaves it smaller than intended
            box = o.w / o.h
            r.check(1 / 1.15 <= box / shape <= 1.15, f"{where(o)}: box {o.w}x{o.h} doesn't match its art's shape (about {round(o.h * shape)}x{o.h})")
        if o.front:
            r.check(o.bottom >= walk["y_max"] - 20, f"{where(o)}: a foreground object must sit below the walk lane (bottom >= {walk['y_max'] - 20})")
        elif p in ("floor", "facade"):
            r.check(floor_lo <= o.bottom <= floor_hi, f"{where(o)}: should stand on the floor (bottom {o.bottom}, floor line {floor_top}..{floor_hi})")
            if p == "facade":
                r.check(tpl in ("street", "waterfront"), f"{where(o)}: building facades are for outdoor scenes")
        elif p in ("wall", "window", "mounted"):
            if tpl in ("interior", "station"):
                r.check(o.bottom <= floor_top - 8, f"{where(o)}: wall object reaches the floor (bottom {o.bottom} > {floor_top - 8})")
                r.check(o.y >= ceil + 6, f"{where(o)}: wall object runs into the ceiling (top {o.y} < {ceil + 6})")
                if tpl == "station":
                    r.check(o.bottom <= SIGNAGE[0] or o.y >= SIGNAGE[1], f"{where(o)}: covers the station's signage band")
            else:
                on_facade = any(overlap(o, f) >= 0.6 * o.area for f in facades)
                on_pole = p == "mounted" and any(x_overlap(o, pl) > 0 and abs(o.bottom - pl.y) <= 40 for pl in poles)
                r.check(on_facade or on_pole, f"{where(o)}: is floating; outdoors it must hang on a building facade{' or sit on a pole' if p == 'mounted' else ''}")
            if p == "window":
                r.check(tpl == "interior", f"{where(o)}: windows are for interiors")
        elif p == "ceiling":
            r.check(ceil is not None, f"{where(o)}: no ceiling in a {tpl} scene")
            r.check(o.y <= 240, f"{where(o)}: should hang from the ceiling (top {o.y} > 240)")
            r.check(o.bottom <= floor_top - 300, f"{where(o)}: hangs low enough to hit someone's head")
        if o.prop == "sign" and o.label:
            font = min(40, o.h * 0.5)
            r.check(len(o.label) * font * 0.62 <= o.w - 20, f"{where(o)}: label '{o.label}' doesn't fit")

    # ---------------------------------------------------------------- the arrangement
    def plane(o: Obj) -> str:
        p = place.get(o.id)
        if o.front:
            return "front"
        return {"floor": "floor", "facade": "facade", "wall": "wall", "window": "wall", "mounted": "wall", "ceiling": "ceiling"}.get(p or "", "other")

    for i, a in enumerate(props):
        for b in props[i + 1 :]:
            pa, pb = plane(a), plane(b)
            ov = overlap(a, b)
            if not ov:
                continue
            small = min(a.area, b.area)
            pair = (a.prop, b.prop) if a.bottom >= b.bottom else (b.prop, a.prop)
            if pa == pb == "floor" and pair in IN_FRONT_OF and abs(a.bottom - b.bottom) > 2:
                r.ok()
            elif pa == pb and pa in ("floor", "wall", "ceiling", "front"):
                r.check(ov <= 0.05 * small, f"scene {sid}: {a.id} and {b.id} overlap ({ov / small:.0%} of the smaller)")
            elif {pa, pb} == {"wall", "ceiling"}:
                # ceiling things (pipes, lanterns, fans) are drawn over the wall, so they'd cover it
                r.check(ov <= 0.03 * small, f"scene {sid}: {a.id} and {b.id} overlap; the ceiling one covers the wall one")
            elif {pa, pb} == {"wall", "floor"}:
                wall, fl = (a, b) if pa == "wall" else (b, a)
                r.check(ov <= 0.25 * wall.area, f"scene {sid}: {wall.id} is mostly hidden behind {fl.id} ({ov / wall.area:.0%})")
            else:
                r.ok()
            if a.kind == "hotspot" and b.kind == "hotspot":
                r.check(ov <= 0.15 * small, f"scene {sid}: clickable {a.id} and {b.id} overlap, so clicks are ambiguous")

    exits = [o for o in objs if o.kind == "exit"]
    for e in exits:
        for o in props:
            if plane(o) in ("ceiling",):
                continue
            r.check(not overlap(o, e, pad=30), f"scene {sid}: {o.id} crowds the exit {e.id}")
    if tunnel:
        for o in props:
            r.check(not overlap(o, tunnel), f"scene {sid}: {o.id} stands in front of the tunnel mouth")

    for n in (o for o in objs if o.kind == "npc"):
        feet = n.bottom
        r.check(floor_top - 40 <= feet <= walk["y_max"], f"scene {sid}: {n.id}'s feet ({feet}) aren't on the floor")
        for o in props:
            if plane(o) != "floor" or x_overlap(n, o) <= 0.2 * n.w:
                continue
            behind = o.prop in STAND_BEHIND and feet <= o.bottom - 5
            r.check(behind, f"scene {sid}: {n.id} is standing inside {o.id}")
        for e in exits:
            r.check(not overlap(n, e, pad=20), f"scene {sid}: {n.id} blocks the exit {e.id}")

    for o in objs:
        if o.kind in ("hotspot", "npc", "exit"):
            cx = o.x + o.w / 2
            r.check(walk["x_min"] - 120 <= cx <= walk["x_max"] + 120, f"scene {sid}: {o.id} is out of reach (centre x {cx})")
    sx = scene["spawn"]["x"]
    r.check(all(not (e.x - 60 <= sx <= e.right + 60) for e in exits), f"scene {sid}: the spawn point is on top of an exit")

    # density: enough objects for the width, and no long empty stretch of wall
    need = max(8, int(W / 240))
    r.check(len(props) >= need, f"scene {sid}: only {len(props)} objects for a {W}px scene (want {need}+)")
    spans = sorted((o.x, o.right) for o in objs if o.kind != "exit" and not (plane(o) == "ceiling" and o.w > W * 0.5))
    edge, gap, gap_at = 140.0, 0.0, 0.0
    for x0, x1 in spans:
        if x0 - edge > gap:
            gap, gap_at = x0 - edge, edge
        edge = max(edge, x1)
    if W - 140 - edge > gap:
        gap, gap_at = W - 140 - edge, edge
    r.check(gap <= 480, f"scene {sid}: empty stretch of {gap:.0f}px starting at x={gap_at:.0f}")
