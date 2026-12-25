# ADRIA BAY

**ADRIA BAY** is a browser-first 3D coastal driving game prototype inspired by Dalmatian places such as Split, Vodice and Tribunj. It runs in a modern browser and does not require Unity.

## Play

Once GitHub Pages is enabled for this repository and the deployment workflow succeeds, open:

https://teo122232.github.io/adria-bay/

The project is a static website. For local testing, serve the repository folder with a small local web server (ES modules are not intended to be opened directly with \`file://\`).

## Controls

- **W / Arrow Up:** accelerate
- **S / Arrow Down:** brake or reverse
- **A / D / Arrow Left / Arrow Right:** steer
- **Space:** handbrake
- **C:** switch chase / overhead camera
- **R:** reset the car

Touch controls are also included for smaller screens.

## Current prototype features

- An OpenStreetMap importer that requests real coastline, roads, building footprints, woodland/orchard polygons and named places for the Vodice–Tribunj–Srima area at game start.
- Coastline-derived land shapes and road surfaces built from projected geographic coordinates.
- Simplified 3D building masses generated from real OSM building footprints.
- Instanced Mediterranean pine and olive-tree placeholders placed from mapped woodland and orchard areas where available.
- A minimap drawn from the imported coastline and roads, plus the OpenStreetMap attribution notice.
- A temporary test-area fallback if all Overpass endpoints are unavailable.
- The player car and arcade-style driving controls remain a prototype.

## What this is — and is not

This is the **first browser-playable greybox**, not a finished open-world game. The map importer uses real OSM coastline, road and building geometry, but its buildings are simplified extrusions and the vegetation is procedural. Terrain relief is currently an approximate visual base, not a measured elevation/DEM import; exact ground heights, detailed landmark models, high-quality textures and a visual comparison against the user's reference map are still outstanding. Driving currently has simple arcade movement and a land-boundary check; it does not yet include realistic vehicle physics, detailed road collision, traffic, pedestrians, missions, save data or the empire-building systems.

The separately generated Meshy house and yacht previews are not imported into this browser build. Their export files are not in the repository, so the browser prototype uses its own temporary geometry for now.

## Technology and map data

- HTML and CSS for the game shell and HUD.
- JavaScript ES modules and Three.js loaded from jsDelivr.
- OpenStreetMap data requested through public Overpass API services (no API key).
- Map projection uses a local metric approximation for this small regional area.
- OpenStreetMap data is available under ODbL; the game displays the required attribution and links to the licence information.
- GitHub Actions and GitHub Pages for static hosting.

## Development

The deployment workflow checks the game module with \`node --check\` and publishes the static files on pushes to \`main\`. GitHub Pages must be enabled for the repository with **Settings → Pages → Build and deployment → Source: GitHub Actions** before the first successful publication.
