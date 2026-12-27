# Tonight's sky: a telescope planner
Plain files, no build step to serve it.

- `js/night.js` positions, times and the night's windows (Astronomy Engine, MIT). `js/rate.js` the 0 to 10 rating (Crumey 2014 threshold model, Krisciunas and Schaefer moonlight). `js/map.js` the sky map. `js/store.js` saving. `js/app.js` the page.
- `mine.json` (optional, never put it online) can hold a starting place and telescope. Without it the page opens on a marked example, and the place someone sets stays on their device.
- `data/comets.json` is refreshed twice a week by `tools/comets.py` from the Minor Planet Center. Clouds are read by the page from Open-Meteo.com.
- `sw.js` keeps a copy for places with no signal. When a file is added, list it there.
- `tools/data.py` and `tools/cities.cjs` make `data/`. Sources: OpenNGC (CC BY-SA 4.0), HYG 4.1 (CC BY-SA 4.0), d3-celestial 0.7.35 (BSD-3), all-the-cities 3.1.0 (GeoNames, CC BY 4.0), tz-lookup (CC0). Font: Figtree (OFL).
- `tools/tests/dump.cjs` then `tools/tests/check.py`: positions and times against JPL DE421 through Skyfield.
