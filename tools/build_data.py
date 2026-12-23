"""Turns public data into assets/data.js (the point field and skyline on the site).

usage: python3 build_data.py <folder with raw downloads> <output data.js>

Raw files (all public):
  bld.json        NYC Open Data 5zhs-2jue  building footprints + roof heights, Lower Manhattan
  boro.geojson    NYC Open Data gthc-hcne  borough boundaries
  upk.json        NYC Open Data kiyv-ks3f  pre-K site directory with seats
  tulsa.geojson   Census TIGERweb          Tulsa County tracts
  svi.json        CDC/ATSDR SVI 2022       EP_HBURD, housing cost burden by tract
  land.json       Natural Earth via world-atlas
"""
import json, math, random, sys
from shapely.geometry import shape, Point, box
from shapely.ops import unary_union, transform
from shapely.prepared import prep

raw, out = sys.argv[1], sys.argv[2]
load = lambda f: json.load(open(f"{raw}/{f}"))
random.seed(11)
N = 4200

# ---------- skyline: a real perspective from the Dumbo waterfront ----------
VLAT, VLON, VZ = 40.70480, -73.98960, 6.0
LOOK = math.radians(284)                 # compass bearing at the centre of the picture
HALF = 0.80                              # half-width of the picture, in tan(angle)
KX, KY = 111320 * math.cos(math.radians(VLAT)), 110950
FT = .3048

def project(e, n, z):
    fwd = e * math.sin(LOOK) + n * math.cos(LOOK)
    rgt = e * math.cos(LOOK) - n * math.sin(LOOK)
    return (rgt / fwd, (z - VZ) / fwd, fwd) if fwd > 30 else None
def enu(lon, lat): return (lon - VLON) * KX, (lat - VLAT) * KY

BINS = 1600
top = [0.0] * BINS
blds = []
for b in load("bld.json"):
    h = (float(b.get("height_roof") or 0) + float(b.get("ground_elevation") or 0)) * FT
    pts = [project(*enu(x, y), h) for x, y in shape(b["the_geom"]).geoms[0].exterior.coords]
    if any(p is None for p in pts): continue
    u0, u1 = min(p[0] for p in pts), max(p[0] for p in pts)
    if u1 < -HALF or u0 > HALF: continue
    d = min(p[2] for p in pts)
    blds.append((d, u0, u1, (h - VZ) / d))
blds.sort()
layers = [[0.0] * BINS for _ in range(3)]
cand = []
for d, u0, u1, v in blds:
    a = max(0, int((u0 + HALF) / (2 * HALF) * BINS)); z = min(BINS - 1, int((u1 + HALF) / (2 * HALF) * BINS))
    k = 0 if d < 1300 else 1 if d < 1900 else 2
    step = 3.9 / d * 1.5                  # one lit window every floor and a half
    for i in range(a, z + 1):
        y = v - step
        u = i / BINS * 2 * HALF - HALF
        while y > max(top[i], .004) and i % 3 == 0:
            cand.append((u, y, d)); y -= step
    for i in range(a, z + 1):
        layers[k][i] = max(layers[k][i], v); top[i] = max(top[i], v)
print("buildings", len(blds), "visible windows", len(cand), "tallest", max(b[3] for b in blds))

def outline(l):                           # run-length: only keep corners
    o = []
    for i, v in enumerate(l):
        v = round(max(v, .012), 4)
        if not o or o[-1][1] != v: o.append([round(i / BINS * 2 * HALF - HALF, 4), v])
    return o

# Brooklyn Bridge: 486 m main span, towers 84 m, deck about 41 m at midspan
CE, CN = enu(-73.99655, 40.70565)
ax = math.radians(-45); dx, dy = math.sin(ax), math.cos(ax)
at = lambda s, z, off=0: project(CE + dx * s + dy * off, CN + dy * s - dx * off, z)
deck = lambda s: 41 - 14 * (s / 243) ** 2 if abs(s) < 243 else 27 - (abs(s) - 243) * .055
def cable(s):
    a = abs(s)
    return 45 + 36 * (a / 243) ** 2 if a < 243 else 81 - (a - 243) / 283 * 62
S = range(-526, 527, 6)
line = lambda f: [[round(p[0], 4), round(p[1], 4)] for s in S if (p := at(s, f(s)))]
bridge = dict(deck=line(deck), cable=line(cable),
    hang=[[round(a[0], 4), round(a[1], 4), round(b[1], 4)] for s in range(-520, 521, 12) if (a := at(s, deck(s))) and (b := at(s, cable(s))) and b[1] > a[1]],
    towers=[])
from shapely.geometry import MultiPoint
for s in (-243, 243):                    # granite tower, 43 m wide, with its two pointed arches
    R = lambda pts: [[round(a, 4), round(b, 4)] for a, b in pts]
    P2 = lambda off, z, a=0: project(CE + dx * (s + a) + dy * off, CN + dy * (s + a) - dx * off, z)[:2]
    body = MultiPoint([P2(o, z, a) for o in (-21, 21) for z in (0, 84) for a in (-8, 8)]).convex_hull
    arches = [[P2(c + w, z) for w, z in ((-5.2, 36), (-5.2, 60), (-3.4, 67), (0, 72), (3.4, 67), (5.2, 60), (5.2, 36))] for c in (-9.5, 9.5)]
    bridge["towers"].append(dict(body=R(body.exterior.coords), arches=[R(a) for a in arches]))
wt = project(*enu(-74.0134, 40.7130), 541)   # One World Trade Center's spire
bridge["spire"] = [round(wt[0], 4), round((417 - VZ) / wt[2], 4), round(wt[1], 4)]
lights = [(p[0], p[1], 1) for s in range(-526, 527, 3) if (p := at(s, cable(s))) and abs(p[0]) < HALF]

random.shuffle(cand)
win = [(c[0], c[1], 0) for c in cand[:N - len(lights)]]
sky = sorted(win + lights)
while len(sky) < N: sky.append(random.choice(win))
sky.sort()

def sample(geom, n, sx=1.0):
    p = prep(geom); a, b, c, d = geom.bounds; r = []
    while len(r) < n:
        q = (random.uniform(a, c), random.uniform(b, d))
        if p.contains(Point(q)): r.append(q)
    return r
def norm(pts, bounds, sx):               # to 0..1 of the longer side, y down
    a, b, c, d = bounds; w, h = (c - a) * sx, d - b; m = max(w, h)
    return [(((x - a) * sx + (m - w) / 2) / m, ((d - y) + (m - h) / 2) / m) for x, y in pts], m

# ---------- New York: every site in the city's pre-K directory ----------
nyc = unary_union([shape(f["geometry"]).buffer(0) for f in load("boro.geojson")["features"]]).simplify(.0002)
sites = [(float(u["longitude"]), float(u["latitude"]), int(u.get("seats") or 0)) for u in load("upk.json") if u.get("longitude")]
sites = [s for s in sites if nyc.bounds[0] - .01 < s[0] < nyc.bounds[2] + .01 and nyc.bounds[1] - .01 < s[1] < nyc.bounds[3] + .01]
sx = math.cos(math.radians(40.7))
allp = [(x, y, s) for x, y, s in sites] + [(x, y, -1) for x, y in sample(nyc, N - len(sites))]
allp.sort()
xy, m = norm([(p[0], p[1]) for p in allp], nyc.bounds, sx)
city = [(a, b, p[2]) for (a, b), p in zip(xy, allp)]
walk = 800 / (m * 110950)                 # a ten-minute walk, in picture units
met = lambda g: transform(lambda x, y: (x * KX, y * KY), g)
nm = met(nyc); cov = unary_union([Point(x * KX, y * KY).buffer(800) for x, y, _ in sites]).intersection(nm).area / nm.area
seats = sorted(s[2] for s in sites)
stats = dict(sites=len(sites), seats=sum(seats), cover=round(cov * 100), median=seats[len(seats) // 2], small=round(100 * sum(1 for s in seats if s <= 36) / len(seats)))
print(stats)

# ---------- Tulsa: housing cost burden by tract ----------
hb = {f["attributes"]["FIPS"]: f["attributes"]["EP_HBURD"] for f in load("svi.json")["features"]}
view = box(-96.10, 35.995, -95.76, 36.25)
tr = [(shape(f["geometry"]).intersection(view), hb.get(f["properties"]["GEOID"], -1)) for f in load("tulsa.geojson")["features"]]
tr = [(g, v) for g, v in tr if g.area > 0]
P = []
total = sum(g.area for g, _ in tr)
for g, v in tr:
    P += [(x, y, v) for x, y in sample(g.buffer(-.0009) if not g.buffer(-.0009).is_empty else g, max(4, round(N * g.area / total)))]
random.shuffle(P); P = P[:N]
while len(P) < N: P.append(random.choice(P))
P.sort()
xy, _ = norm([(p[0], p[1]) for p in P], view.bounds, math.cos(math.radians(36.1)))
tulsa = [(a, b, max(0, p[2])) for (a, b), p in zip(xy, P)]
vals = sorted(v for _, v in tr if v >= 0); print("tracts", len(tr), "burden", vals[0], vals[len(vals)//2], vals[-1])

# ---------- the Atlantic: Tulsa, New York, Cartagena, Cyprus ----------
def topo(t, name):
    sc, tl = t["transform"]["scale"], t["transform"]["translate"]; arcs = []
    for a in t["arcs"]:
        x = y = 0; r = []
        for dx_, dy_ in a: x += dx_; y += dy_; r.append((x * sc[0] + tl[0], y * sc[1] + tl[1]))
        arcs.append(r)
    ring = lambda ids: [p for i in ids for p in (arcs[i] if i >= 0 else arcs[~i][::-1])]
    from shapely.geometry import Polygon
    return unary_union([Polygon(ring(pl[0])).buffer(0) for g in t["objects"][name]["geometries"] for pl in (g["arcs"] if g["type"] == "MultiPolygon" else [g["arcs"]])])
merc = lambda lat: math.degrees(math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)))
land = transform(lambda x, y, z=None: (x, merc(y)), topo(load("land.json"), "land").intersection(box(-112, 8, 48, 62)))
wb = (-112, merc(8), 48, merc(62)); wm = wb[2] - wb[0]
W = lambda lon, y: ((lon - wb[0]) / wm, (wb[3] - y) / wm)
places = {"Tulsa": (-95.99, 36.15), "New York": (-73.99, 40.7), "Cartagena": (-.98, 37.6), "Cyprus": (33.0, 34.8)}
pl = {k: W(x, merc(y)) for k, (x, y) in places.items()}
arcs_ = []
for a, b, n in (("Tulsa", "New York", 150), ("New York", "Cartagena", 420), ("Cartagena", "Cyprus", 210)):
    (x0, y0), (x1, y1) = pl[a], pl[b]; lift = .24 * (x1 - x0)
    arcs_ += [(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - math.sin(math.pi * t) * lift, 1) for t in (i / (n - 1) for i in range(n))]
world = sorted(arcs_ + [(*W(x, y), 0) for x, y in sample(land, N - len(arcs_))])

q = lambda v: round(v * 1000)
data = dict(n=N, half=HALF, sky=[[q(a), q(b), c] for a, b, c in sky], layers=[outline(l) for l in layers], bridge=bridge,
    city=[[q(a), q(b), c] for a, b, c in city], walk=round(walk, 5), stats=stats,
    tulsa=[[q(a), q(b), round(c)] for a, b, c in tulsa], world=[[q(a), q(b), c] for a, b, c in world], places={k: [round(v[0], 4), round(v[1], 4)] for k, v in pl.items()}, worldH=round((wb[3] - wb[1]) / wm, 4))
for k in ("sky", "city", "tulsa", "world"): data[k] = [v for r in data[k] for v in r]
open(out, "w").write("window.FIELD=" + json.dumps(data, separators=(",", ":")) + ";")
