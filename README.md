# Voyager tracker

3D model of the solar system showing where Voyager 1 and 2 are today. Live: https://mattipuh.github.io/voyager/

Positions come from NASA JPL Horizons and news from NASA's Voyager feed. `.github/workflows/voyager-update.yml` runs `update_voyager.py` daily to refresh `data.json`. Planet positions are computed in the page with Astronomy Engine. The heliosphere shape is illustrative.

## Deep future view
`deep.js` plots both probes coasting in straight lines among 21 nearby stars for up to 300,000 years. Star data (`stars.json`) comes from Gaia DR3 and Hipparcos and is built by `tools/build_stars.py`; close-approach times are computed in the browser. Needs to be served over http(s).
