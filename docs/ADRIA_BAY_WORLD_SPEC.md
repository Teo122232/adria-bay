# ADRIA BAY — World & Map Specification

Status: production planning baseline  
Target engine: Three.js browser game (GitHub Pages); no Unreal Engine dependency  
Budget target: €0

## 1. Creative direction

ADRIA BAY is a realistic, drivable Adriatic coastal region inspired by the real places Vodice, Tribunj and Srima in Dalmatia, Croatia. The world must be recognizable from its geography and landmarks rather than being a generic round island.

The intended experience is a free-roam coastal driving game. The first priority is a believable, geographically grounded world and excellent driving feel. Story missions, garages, progression, money and business/empire systems come after the core map and vehicle are solid.

## 2. Geographic scope

The initial playable region includes:
- Vodice as the main urban centre, with its waterfront, marina, beaches and surrounding residential streets.
- Tribunj, especially its distinctive old-town peninsula/island, stone bridge, dense stone houses, red roofs, narrow streets, church/tower and harbour.
- Srima and the coastal connection between Srima and Vodice.
- The real connecting roads, coastline, coves, nearby islands, fields, pine-covered slopes and hinterland.

Important user-requested landmarks and visual targets:
- Hotel Olympia Sky and the surrounding Olympia hotel area in Vodice.
- Hangar beach and the Vodice promenade.
- The flower-shaped memorial to fallen WWII soldiers in Vodice, treated as a separate landmark from the hotel.
- Marinas, moored yachts and small boats in appropriate coastal locations.

These are target features, not claims that they have already been modelled.

## 3. Geographic data rules

Do not draw another guessed circular island or hand-sketched coastline and call it accurate.

Preferred source hierarchy:
1. OpenStreetMap coastline, roads, paths, building footprints, land-use and place data.
2. A suitable openly licensed elevation/terrain dataset for hills and slopes.
3. On-site/reference photography and user-approved visual references for landmark appearance.
4. Procedural dressing only after the geographic base is correct.

Implementation note: the browser currently requests the regional OSM geometry at game start through public Overpass endpoints. OSM features are projected into a local metric coordinate system before rendering. If Overpass is unavailable, the game uses a clearly identified offline test area rather than presenting placeholder geometry as the real map.

For OpenStreetMap-derived data, retain the required attribution and comply with the ODbL. Record the data source, retrieval date, licence and any processing steps alongside imported data.

Reference place-centre coordinates (approximate orientation anchors only; not a boundary or surveyed position):
- Tribunj: 43.75617 N, 15.74612 E
- Vodice: 43.76083 N, 15.78278 E
- Srima: 43.74575 N, 15.80201 E

For world construction, transform geographic coordinates into a metric projected coordinate system suitable for the region (UTM zone 33N / EPSG:32633 is the expected working projection). Choose a stable local origin near the centre of the playable area to keep Unreal coordinates manageable. Do not treat latitude/longitude degrees as metres.

## 4. Map-production pipeline

1. Define and save a bounding box covering Tribunj, Vodice, Srima, the connecting coastline and enough hinterland for driving.
2. Acquire the required OSM features and preserve attribution metadata.
3. Convert coordinates into local metric coordinates and inspect the resulting extents.
4. Build coastline and land/water masks from the sourced geometry.
5. Generate a first terrain surface; use a real elevation source when available rather than inventing precise heights.
6. Import road centre-lines and classify roads by type/width before generating drivable surfaces.
7. Import building footprints as placement guides; replace important landmarks with carefully modelled assets.
8. Add vegetation, beaches, piers, yachts, street furniture and lighting only after the base geography passes review.
9. Compare top-down and ground-level views against real reference imagery; correct mismatches before expanding the map.

## 5. Browser-game implementation principles

- Keep the project browser-based with Three.js, JavaScript and GitHub Pages; do not require Unreal Engine or local software installation.
- Build the map from geographic source data in a repeatable import pipeline, then render terrain, roads, buildings and vegetation in Three.js.
- Prefer free, openly licensed data and tools; keep source and licence attribution in the repository.
- Do not add paid plugins, paid assets, subscriptions or services. If a feature cannot be achieved at €0, document the limitation and find a free alternative.
- Use modular reusable environment assets and chunked loading if the world size requires it.
- Optimise early: use instancing for vegetation, simplified collision and sensible texture sizes.
- Keep a clear distinction between greybox placeholders, imported reference data and final-quality assets.

## 6. Quality gates

A phase is not complete just because files were generated or a workflow passed.

### Map gate
- The relative positions and shapes of Vodice, Tribunj and Srima are recognizable.
- The Tribunj peninsula and bridge are in the correct geographic relationship.
- Coastline, roads and major coves are sourced from real geographic data.
- No placeholder circular island is presented as the real map.

### Landmark gate
- Major landmarks are placed in their correct areas.
- Hotel Olympia Sky and the memorial are separate locations.
- Important buildings are visually checked against reference images.

### Playability gate
- The player can drive continuously along the intended roads.
- Vehicle collision, camera, controls and performance are tested in the target build.
- A successful GitHub deployment or asset-generation job is not, by itself, proof that the game looks or plays correctly.

## 7. Current known status (baseline)

The existing repository is a browser-based Three.js prototype and remains the chosen project target. A live OSM importer is now implemented for coastline-derived land shapes, real road centerlines, building footprints, woodland/orchard polygons and named places around Vodice, Tribunj and Srima. Its browser runtime and visual output still require checking in the game. Buildings and vegetation remain simplified; terrain heights are approximate and must later be replaced with a suitable DEM. The importer is not yet proof that the final map matches the reference image.

This specification is the agreed target for future work; it does not claim that these features have already been implemented.
