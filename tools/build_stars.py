#!/usr/bin/env python3
"""One-off: build stars.json (nearby stars, ecliptic J2000 frame, light-years and ly/yr)
from Gaia DR3 (gaia.csv, parallax > 125 mas) plus a few Hipparcos values.
Usage: python3 tools/build_stars.py gaia.csv stars.json"""
import csv, json, math, sys
K = 4.740470446          # km/s per (arcsec/yr * pc)
LY_PC = 3.261563777
KMS_LYYR = 1.0227e-6 * 1  # 1 km/s in pc/yr = 1.0227e-6 pc/yr
OBL = math.radians(23.4392911)

gaia = list(csv.DictReader(open(sys.argv[1])))
def g(ra, dec, tol=0.05):
    for r in gaia:
        if abs(float(r["ra"]) - ra) < tol and abs(float(r["dec"]) - dec) < tol:
            return float(r["ra"]), float(r["dec"]), float(r["parallax"]), float(r["pmra"]), float(r["pmdec"]), (float(r["radial_velocity"]) if r["radial_velocity"] else None)
    raise SystemExit(f"no Gaia row near {ra},{dec}")

# name, spectral note, source, position tuple, literature RV (km/s) used only when Gaia has none
S = [
 ("Proxima Centauri","red dwarf",    g(217.39,-62.68),None),
 ("Alpha Centauri A/B","sun-like pair",(219.92040813,-60.83514522,754.81,-3679.25,473.67,None),-22.3),
 ("Barnard's Star","red dwarf",      g(269.45,4.74),None),
 ("Wolf 359","red dwarf",            g(164.10,7.00),19.5),
 ("Lalande 21185","red dwarf",       g(165.83,35.95),None),
 ("Sirius","bright A star + white dwarf",(101.28854105,-16.71314306,379.21,-546.01,-1223.07,None),-5.5),
 ("Luyten 726-8 (UV Ceti)","pair of red dwarfs",g(24.77,-17.95),None),
 ("Ross 154","red dwarf",            g(282.46,-23.84),None),
 ("Ross 248","red dwarf",            g(355.48,44.17),None),
 ("Epsilon Eridani","orange dwarf, with a debris disk",(53.23509022,-9.45830604,310.94,-975.17,19.49,None),16.3),
 ("Lacaille 9352","red dwarf",       g(346.50,-35.85),None),
 ("Ross 128","red dwarf",            g(176.94,0.80),-31.1),
 ("Procyon","bright F star + white dwarf",(114.82724202,5.22750758,284.56,-714.59,-1036.80,None),-3.2),
 ("61 Cygni","pair of orange dwarfs",g(316.75,38.76),None),
 ("Struve 2398","pair of red dwarfs",g(280.68,59.64),None),
 ("Groombridge 34","pair of red dwarfs",g(4.61,44.02),None),
 ("DX Cancri","red dwarf",           g(127.45,26.77),None),
 ("Epsilon Indi","orange dwarf, with brown dwarfs",g(330.87,-56.80),None),
 ("Tau Ceti","sun-like star",        g(26.01,-15.93),-16.7),
 ("GJ 1061","red dwarf",             g(54.00,-44.51),None),
 ("Luyten's Star","red dwarf",       g(111.85,5.21),None),
 ("Gliese 445","red dwarf (Voyager 1's closest pass)",(176.9394079814786,78.69329745305299,190.32514271529305,748.4182886031707,480.80430000482306,-111.504585),None),
]
out = []
for name, kind, (ra, dec, plx, pmra, pmde, rv), lit in S:
    src = "Gaia DR3" if (name not in ("Alpha Centauri A/B","Sirius","Epsilon Eridani","Procyon")) else "Hipparcos"
    if rv is None:
        rv, rvs = (lit, "literature, approximate") if lit is not None else (0.0, "not measured, assumed 0")
    else:
        rvs = "Gaia DR3"
    d_pc = 1000.0 / plx
    a, d = math.radians(ra), math.radians(dec)
    # position (pc) and velocity (km/s) in equatorial axes
    pos = [d_pc*math.cos(d)*math.cos(a), d_pc*math.cos(d)*math.sin(a), d_pc*math.sin(d)]
    e_ra = [-math.sin(a), math.cos(a), 0]
    e_de = [-math.sin(d)*math.cos(a), -math.sin(d)*math.sin(a), math.cos(d)]
    e_r  = [math.cos(d)*math.cos(a), math.cos(d)*math.sin(a), math.sin(d)]
    vt_ra = K * (pmra/1000.0) * d_pc   # km/s
    vt_de = K * (pmde/1000.0) * d_pc
    vel = [vt_ra*e_ra[i] + vt_de*e_de[i] + rv*e_r[i] for i in range(3)]
    def ecl(v):  # equatorial -> ecliptic J2000
        c, s = math.cos(OBL), math.sin(OBL)
        return [v[0], c*v[1] + s*v[2], -s*v[1] + c*v[2]]
    p = [x*LY_PC for x in ecl(pos)]
    v = [x*1.0227e-6*LY_PC for x in ecl(vel)]   # ly/yr
    out.append({"name": name, "kind": kind, "dist_ly": round(d_pc*LY_PC, 2), "p": [round(x, 4) for x in p],
                "v": [round(x, 9) for x in v], "speed_kms": round(math.hypot(*vel), 1),
                "src": src, "rv_src": rvs})
    print(f"{name:26s} {d_pc*LY_PC:6.2f} ly  v={math.hypot(*vel):6.1f} km/s  rv={rv:7.1f} ({rvs})")
json.dump(out, open(sys.argv[2], "w"), indent=1, ensure_ascii=False)
