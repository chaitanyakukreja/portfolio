"""Draws the project covers in assets/covers from public data and the counts in each project.
usage: python3 build_covers.py <raw folder> <data.js> <output folder>"""
import json, math, random, sys
from shapely.geometry import shape, box, LineString, MultiPolygon
from shapely.ops import unary_union, polygonize, transform
raw, dj, out = sys.argv[1:4]
D = json.loads(open(dj).read()[13:-1]); load = lambda f: json.load(open(f"{raw}/{f}"))
random.seed(4); W, H = 800, 600
NIGHT, DEEP, SKY, SUN, PEACH, LIGHT = "#10152A", "#0B0F20", "#8FA6D8", "#FF8A5B", "#FFC59E", "#F3EEE6"
RAMP = ["#232A4C", "#3F3862", "#74476C", "#B4586A", "#F07A5C", "#FFC59E"]
def save(n, bg, body): open(f"{out}/{n}.svg", "w").write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMid slice"><rect width="{W}" height="{H}" fill="{bg}"/>{body}</svg>')
def path(g, f):
    gs = g.geoms if hasattr(g, "geoms") else [g]
    return "".join("M" + "L".join(f"{x:.1f} {y:.1f}" for x, y in (f(*p[:2]) for p in r.coords)) + "Z" for a in gs if a.geom_type == "Polygon" for r in [a.exterior, *a.interiors])

# Tulsa tracts, filling the frame
v = box(-96.085, 36.02, -95.79, 36.20); hb = {f["attributes"]["FIPS"]: f["attributes"]["EP_HBURD"] for f in load("svi.json")["features"]}
f = lambda x, y: ((x + 96.085) / .295 * W, (36.20 - y) / .18 * H)
b = ""
for t in load("tulsa.geojson")["features"]:
    g = shape(t["geometry"]).intersection(v).simplify(.0004); q = hb.get(t["properties"]["GEOID"], 0)
    if not g.is_empty: b += f'<path d="{path(g, f)}" fill="{RAMP[max(0, min(5, int((q - 6) / 8)))]}"/>'
save("dvi", NIGHT, f'<g stroke="{NIGHT}" stroke-width="3">{b}</g>')

# New York: pre-K sites sized by seats
c, b = D["city"], ""; k = 1000
for i in range(0, len(c), 3):
    x, y, s = c[i] / k * W * 1.3 - 150, c[i+1] / k * W * 1.3 - 190, c[i+2]
    b += f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{1.6 if s < 0 else math.sqrt(s) * .62:.1f}" fill="{"#39436E" if s < 0 else PEACH if s > 100 else SUN}" opacity="{1 if s < 0 else .78}"/>'
save("child", NIGHT, b)

# Mar Menor: OpenStreetMap outline of the lagoon
ways = [LineString([(p["lon"], p["lat"]) for p in m["geometry"]]) for e in load("mm.json")["elements"] if e["type"] == "relation" for m in e["members"] if m["type"] == "way" and m.get("role") != "inner" and len(m.get("geometry") or []) > 1]
lag = max(polygonize(unary_union(ways)), key=lambda g: g.area); a, s_, e_, n = lag.bounds; sc = 520 / (n - s_)
f = lambda x, y: (430 + (x - a) * sc * math.cos(math.radians(37.7)), 40 + (n - y) * sc); d = path(lag.simplify(.0006), f)
b = "".join(f'<path d="{d}" fill="none" stroke="#7FC3C4" stroke-opacity="{.30 - i*.05:.2f}" stroke-width="{16 + i*26}" stroke-linejoin="round"/>' for i in range(5, -1, -1)) + f'<path d="{d}" fill="#1B8F95"/><path d="{d}" fill="none" stroke="#BFE6DF" stroke-width="3"/>'
for i, (y0, y1) in enumerate(((120, 170), (260, 250), (420, 330))):
    pts = [(40 + t * 82, y0 + (y1 - y0) * t / 5 + 18 * math.sin(t * 1.7 + i)) for t in range(6)]
    b += f'<path d="M{"L".join(f"{x:.0f} {y:.0f}" for x, y in pts)}" fill="none" stroke="{SUN}" stroke-width="3" stroke-dasharray="2 10" stroke-linecap="round"/>' + "".join(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="22" fill="{SUN}" opacity=".18"/><circle cx="{x:.0f}" cy="{y:.0f}" r="8" fill="{SUN}"/>' for x, y in pts[::2])
save("lagoon", "#12283A", b)

# Weight of the Cloud: data centers mapped in OpenStreetMap, lower 48
def topo(t, nme):
    from shapely.geometry import Polygon
    s, l = t["transform"]["scale"], t["transform"]["translate"]; A = []
    for a_ in t["arcs"]:
        x = y = 0; r = []
        for p, q_ in a_: x += p; y += q_; r.append((x * s[0] + l[0], y * s[1] + l[1]))
        A.append(r)
    R = lambda ids: [p for i in ids for p in (A[i] if i >= 0 else A[~i][::-1])]
    return MultiPolygon([Polygon(R(p[0])).buffer(0) for g in t["objects"][nme]["geometries"] for p in g["arcs"] if len(R(p[0])) > 200])
us = topo(load("states.json"), "nation").intersection(box(-125.5, 24, -66, 50)).simplify(.06)
f = lambda x, y: (30 + (x + 125) / 58.5 * 740, 70 + (49.6 - y) / 25.2 * 430)
pts = [((e.get("center") or e)["lon"], (e.get("center") or e)["lat"]) for e in load("dc.json")["elements"]]
pts = [p for p in pts if -125 < p[0] < -66 and 24 < p[1] < 50]; print("data centers drawn", len(pts))
save("cloud", DEEP, f'<path d="{path(us, f)}" fill="#1A2140" stroke="#3A4678" stroke-width="1.5"/>' + "".join(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="11" fill="{SUN}" opacity=".10"/>' for x, y in (f(*p) for p in pts)) + "".join(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="2" fill="{PEACH}"/>' for x, y in (f(*p) for p in pts)))

# Library: 24 studies on the shelf, the 11 core ones lit
core = {1, 3, 4, 7, 9, 10, 13, 15, 18, 20, 22}; b = ""
for i in range(24):
    h = 250 + (i * 37) % 130; x = 40 + i * 30; col = SUN if i in core else "#2E3862"
    b += f'<rect x="{x}" y="{470-h}" width="26" height="{h}" rx="2" fill="{col}"/><rect x="{x}" y="{470-h+26}" width="26" height="5" fill="{NIGHT}" opacity=".45"/><rect x="{x}" y="{470-h+38}" width="26" height="2" fill="{NIGHT}" opacity=".45"/>'
save("bpl", "#1A2140", b + f'<rect y="470" width="{W}" height="12" fill="{SKY}"/><rect y="482" width="{W}" height="118" fill="{NIGHT}"/>')

# Back office: 500 transactions, 150 requisitions, 50 events, one mark each
b = "".join(f'<rect x="{42+(i%50)*14.4:.1f}" y="{72+(i//50)*27+gap:.0f}" width="10" height="21" rx="2.4" fill="{col}"/>' for n_, col, gap in ((500, SKY, 0), (150, SUN, 296), (50, LIGHT, 403)) for i in range(n_))
save("ops", "#1C2448", b)

# Blood cells: 358 of them, one lit. First of 358 entries.
b, done, tries = "", [], 0
while len(done) < 358 and tries < 400000:
    tries += 1; r = random.uniform(11, 16.5); x, y = random.uniform(-5, W + 5), random.uniform(-5, H + 5)
    if all((x-p)**2 + (y-q_)**2 > (r+s+.6)**2 for p, q_, s in done): done.append((x, y, r))
star = min(range(len(done)), key=lambda i: abs(done[i][0]-500) + abs(done[i][1]-210)); print("cells", len(done))
for i, (x, y, r) in enumerate(done):
    o, inn = ("#FFC59E", "#FFF3E6") if i == star else ("#A33A55", "#7C2947")
    if i == star: b += f'<circle cx="{x:.0f}" cy="{y:.0f}" r="60" fill="{SUN}" opacity=".35"/>'
    b += f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{r:.1f}" fill="{o}"/><circle cx="{x:.0f}" cy="{y:.0f}" r="{r*.5:.1f}" fill="{inn}"/>'
save("cells", "#2A1530", b)
