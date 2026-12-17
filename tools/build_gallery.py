#!/usr/bin/env python3
"""One-off: build images.json from a hand-picked list of NASA Image Library ids.
Picks the best-sized file NASA actually hosts for each id. Usage: python3 tools/build_gallery.py images.json"""
import json, sys, urllib.request

# (nasa_id, craft, body, date taken, caption)
PICKS = [
 ("PIA21746", "V1", "Launch",   "1977-09-05", "Voyager 1 lifts off from Cape Canaveral on a Titan/Centaur rocket."),
 ("PIA00029", "V1", "Jupiter",  "1979-01-06", "The first close-up image of Jupiter, the start of a three-month encounter."),
 ("PIA00144", "V1", "Jupiter",  "1979-02-13", "Jupiter with Io (left, above the Great Red Spot) and Europa."),
 ("PIA00012", "V1", "Jupiter",  "1979-03",    "The four Galilean moons seen on approach: Io, Europa, Ganymede, Callisto."),
 ("PIA00022", "V1", "Jupiter",  "1979-03",    "The Great Red Spot, a storm larger than Earth."),
 ("PIA00456", "V2", "Jupiter",  "1979-07",    "The Great Red Spot and the south equatorial belt."),
 ("PIA00459", "V2", "Jupiter",  "1979-07-09", "Europa at Voyager 2's closest approach: an icy, cracked surface."),
 ("PIA00081", "V2", "Jupiter",  "1979-07",    "Ganymede, the largest moon in the solar system, in a mosaic."),
 ("PIA01374", "V1", "Saturn",   "1980-11",    "Saturn's limb and the shadow of its rings seen through the C ring."),
 ("PIA00347", "V2", "Saturn",   "1981-08-26", "Enceladus in color, almost full disk."),
 ("PIA00346", "V2", "Uranus",   "1986-01-24", "A crescent Uranus, a view no one on Earth had seen before the flyby."),
 ("PIA18182", "V2", "Uranus",   "1986-01",    "Uranus as seen by Voyager 2."),
 ("PIA00042", "V2", "Uranus",   "1986-01-24", "Miranda in color, the highest-resolution view of the 480 km moon."),
 ("PIA00049", "V2", "Neptune",  "1989-08",    "Neptune with the Great Dark Spot, the Scooter and Dark Spot 2."),
 ("PIA01982", "V2", "Neptune",  "1989-08",    "Neptune's bright cirrus-like clouds, which change over hours."),
 ("PIA01994", "V2", "Neptune",  "1989-08-25", "Triton, Neptune's largest moon, with patterns of unknown origin."),
 ("PIA01538", "V2", "Neptune",  "1989-08",    "Part of Triton's complex geologic history."),
 ("PIA00450", "V1", "Family Portrait", "1990-02-14", "The Sun, Earth and Venus from beyond Neptune's orbit."),
 ("PIA00453", "V1", "Family Portrait", "1990-02-14", "Six planets in the first portrait of the solar system."),
 ("PIA00452", "V1", "Family Portrait", "1990-02-14", "Pale Blue Dot: Earth from about 6 billion km away."),
]

def get(u):
    with urllib.request.urlopen(u, timeout=30) as r:
        return json.load(r)

def best(nid):
    hrefs = [i["href"].replace("http://", "https://") for i in get("https://images-api.nasa.gov/asset/" + nid)["collection"]["items"]]
    pick = lambda *suf: next((h for s in suf for h in hrefs if h.endswith(s + ".jpg")), None)
    return pick("~thumb"), pick("~medium", "~large", "~small", "~orig")

out = []
for nid, craft, body, date, cap in PICKS:
    meta = get("https://images-api.nasa.gov/search?media_type=image&nasa_id=" + nid)["collection"]["items"][0]["data"][0]
    thumb, full = best(nid)
    if not (thumb and full):
        print("skip (no files):", nid); continue
    out.append({"id": nid, "title": meta["title"], "craft": craft,
                "body": body, "date": date, "caption": cap, "thumb": thumb, "full": full,
                "page": "https://images.nasa.gov/details/" + nid})
    print(nid, full.rsplit("~", 1)[-1])
with open(sys.argv[1], "w") as f:
    json.dump(out, f, indent=1, ensure_ascii=False); f.write("\n")
