#!/usr/bin/env python3
"""Refresh data.json from NASA JPL Horizons and NASA's Voyager news feed.

Run by .github/workflows/voyager-update.yml once a day. Standard library only.
Usage: python3 update_voyager.py data.json

If JPL cannot be reached the script exits with an error and leaves the old
file untouched. If only the news feed fails, the previous news is kept.
"""
import datetime as dt
import json
import sys
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime

HORIZONS = "https://ssd.jpl.nasa.gov/api/horizons.api"
NEWS_FEED = "https://www.nasa.gov/missions/voyager-program/feed/"
UA = {"User-Agent": "voyager-updater (github.com/mattipuh/voyager)"}

PROBES = {"V1": ("-31", "1977-09-06"), "V2": ("-32", "1977-08-21")}
TRAJ_END = "2040-01-01"

# Planet positions at each flyby (heliocentric ecliptic J2000, AU). Historical
# and fixed; inserted so the drawn path passes through the planet.
FLYBYS = {
    "V1": [["1979-03-05", -3.223, 4.194, 0.055], ["1980-11-12", -9.501, -0.362, 0.384]],
    "V2": [["1979-07-09", -3.934, 3.595, 0.073], ["1981-08-25", -9.393, -1.949, 0.408],
           ["1986-01-24", -3.67, -18.767, -0.022], ["1989-08-25", 6.001, -29.607, 0.472]],
}
MONTHS = {m: f"{i:02d}" for i, m in enumerate(
    ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], 1)}


def get(url, timeout=60):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def horizons(cmd, start, stop, step, table):
    params = {
        "format": "json", "COMMAND": f"'{cmd}'", "OBJ_DATA": "'NO'", "MAKE_EPHEM": "'YES'",
        "EPHEM_TYPE": "'VECTORS'", "CENTER": "'500@10'", "START_TIME": f"'{start}'",
        "STOP_TIME": f"'{stop}'", "STEP_SIZE": f"'{step}'", "REF_PLANE": "'ECLIPTIC'",
        "OUT_UNITS": "'AU-D'", "VEC_TABLE": f"'{table}'", "CSV_FORMAT": "'YES'", "VEC_LABELS": "'NO'",
    }
    result = json.loads(get(HORIZONS + "?" + urllib.parse.urlencode(params)))["result"]
    s, e = result.find("$$SOE"), result.find("$$EOE")
    if s < 0 or e < 0:
        raise RuntimeError(f"Horizons returned no ephemeris for {cmd}: {result[:300]}")
    return [[c.strip() for c in line.split(",")] for line in result[s + 5:e].strip().splitlines()]


def iso(calendar):  # "A.D. 2026-Dec-17 00:00:00.0000" -> "2026-12-17"
    y, m, d = calendar.split()[1].split("-")
    return f"{y}-{MONTHS[m]}-{d}"


def probe(cmd, start, today):
    rows = horizons(cmd, start, "1990-01-01", "15d", 1) + horizons(cmd, "1990-01-01", TRAJ_END, "60d", 1)
    traj = {iso(r[1]): [iso(r[1]), round(float(r[2]), 2), round(float(r[3]), 2), round(float(r[4]), 2)] for r in rows}
    tomorrow = (dt.date.fromisoformat(today) + dt.timedelta(days=1)).isoformat()
    n = horizons(cmd, today, tomorrow, "1d", 3)[0]
    now = {"date": iso(n[1]), "x": float(n[2]), "y": float(n[3]), "z": float(n[4]),
           "vx": float(n[5]), "vy": float(n[6]), "vz": float(n[7]), "lt": float(n[8]), "rg": float(n[9])}
    traj[now["date"]] = [now["date"], now["x"], now["y"], now["z"]]
    return traj, now


def news(pages=1):
    items = []
    for page in range(1, pages + 1):
        url = NEWS_FEED if page == 1 else f"{NEWS_FEED}?paged={page}"
        try:
            root = ET.fromstring(get(url, timeout=30))
        except Exception:
            if page == 1:
                raise
            break  # past the last page
        found = 0
        for it in root.iter("item"):
            title, link, pub = ((it.findtext(t) or "").strip() for t in ("title", "link", "pubDate"))
            if not title or not link.startswith("https://"):
                continue
            try:
                date = parsedate_to_datetime(pub).date().isoformat()
            except (TypeError, ValueError):
                date = ""
            items.append({"date": date, "title": title, "link": link})
            found += 1
        if not found:
            break
    return items


def merge_news(old, fresh, cap=300):
    """Keep every item ever seen (by link), newest first."""
    by_link = {n["link"]: n for n in old if isinstance(n, dict) and n.get("link")}
    for n in fresh:
        by_link[n["link"]] = n
    return sorted(by_link.values(), key=lambda n: n.get("date", ""), reverse=True)[:cap]


def main(path):
    today = dt.datetime.now(dt.timezone.utc).date().isoformat()
    try:
        with open(path) as f:
            old = json.load(f)
    except (OSError, ValueError):
        old = {}

    out = {"updated": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%MZ"),
           "source": "NASA JPL Horizons, heliocentric ecliptic J2000, AU",
           "newsSource": NEWS_FEED}
    for key, (cmd, start) in PROBES.items():
        traj, now = probe(cmd, start, today)
        for row in FLYBYS[key]:
            traj[row[0]] = row
        out[key] = {"traj": [traj[d] for d in sorted(traj)], "now": now}
        print(f"{key}: {len(traj)} points, {now['rg']:.2f} AU from Sun on {now['date']}")

    try:
        old_news = old.get("news", [])
        out["news"] = merge_news(old_news, news(pages=1 if len(old_news) >= 30 else 8))
        print(f"news: {len(out['news'])} items")
    except Exception as exc:  # keep yesterday's news rather than failing the update
        out["news"] = old.get("news", [])
        print(f"news feed failed ({exc}); kept {len(out['news'])} previous items")

    with open(path, "w") as f:
        json.dump(out, f, separators=(",", ":"))
        f.write("\n")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "data.json")
