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

- A build-time OpenStreetMap snapshot containing real coastline, roads, building footprints, woodland/orchard polygons and named places for the Vodice–Tribunj–Srima area.
- Coastline-derived land shapes and road surfaces built from projected geographic coordinates.
- A Mapzen/Skadi SRTM HGT elevation tile covering the whole region (about 1 arc-second grid spacing, approximately 30 m), sampled and interpolated into a denser 3D terrain mesh with varied coastal hills and slopes.
- An animated Adriatic water surface with moving wave shapes, subtle sea-colour variation, sun glints and shoreline highlights.
- Simplified 3D building masses generated from real OSM building footprints.
- Detailed Dalmatian stone houses with tiled gable roofs, shutters, doors, windows and balconies, fitted to selected real OSM footprints in Tribunj, Vodice and Srima.
- Church models with raised bell towers, clock faces, bell openings and crosses at mapped church footprints.
- A stone arch bridge model fitted to the OpenStreetMap alignment of Tribunj's "Vanka sela most".
- Layered Mediterranean stone-pine crowns and clustered silver-green olive-tree canopies, instanced from mapped woodland and orchard areas.
- Detailed motor-yacht models with tapered hulls, teak decks, panoramic cabin windows and flybridges in mapped marina waters.
- A minimap drawn from the imported coastline and roads, plus the OpenStreetMap attribution notice.
- A temporary test-area fallback if all Overpass endpoints are unavailable.
- The player car and arcade-style driving controls remain a prototype.

## What this is — and is not

This is the **first browser-playable greybox**, not a finished open-world game. The map uses real OSM coastline, road and building geometry. Terrain heights now come from a public Mapzen/Skadi SRTM HGT tile; its grid spacing is about 1 arc-second (roughly 30 m), although the underlying source data can vary by location. The denser game mesh is interpolated and does not add finer source detail. The water is a custom animated shader, not a fluid simulation. The first detailed architecture, the mapped Tribunj stone bridge, trees and yachts are game-native Three.js models fitted to mapped locations; they are custom stylized models, not photogrammetry or imported Meshy exports. Exact road-surface grading, highly detailed landmark models and a visual comparison against the user's reference map are still outstanding. Driving currently has simple arcade movement and a land-boundary check; it does not yet include realistic vehicle physics, detailed road collision, traffic, pedestrians, missions, save data or the empire-building systems.

The separately generated Meshy house and yacht previews are not imported into this browser build. Their export files are not in the repository, so the browser prototype uses its own temporary geometry for now.

## Technology and map data

- HTML and CSS for the game shell and HUD.
- JavaScript ES modules and Three.js loaded from jsDelivr.
- OpenStreetMap data is collected at build time through public Overpass API services (no API key).
- Terrain elevations use the public Mapzen/Skadi SRTM HGT tile for the N43E015 area.
- Map projection uses WGS84 / UTM zone 33N with a local origin.
- OpenStreetMap attribution and Open-Meteo / Copernicus DEM source links are displayed in the game.
- GitHub Actions and GitHub Pages for static hosting.

## Development

The deployment workflow checks the game module with \`node --check\` and publishes the static files on pushes to \`main\`. GitHub Pages must be enabled for the repository with **Settings → Pages → Build and deployment → Source: GitHub Actions** before the first successful publication.
