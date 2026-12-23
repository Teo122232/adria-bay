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

- A procedural Adriatic coastline with a main island and three smaller islands.
- A curved coastal route, central boulevard and village road.
- A small historic stone old town, modern apartment district, coastal hotels, fishing village and luxury-villa cove.
- Beaches, a promenade, a marina with piers and several placeholder motor yachts.
- Mediterranean pine trees, coastal lighting and a minimap.
- A blue placeholder sport coupe with arcade-style driving and a follow camera.

## What this is — and is not

This is the **first browser-playable greybox**, not a finished open-world game. The map uses procedural placeholder geometry. Driving currently has simple arcade movement and a boundary check; it does not yet include realistic vehicle physics, detailed collision, traffic, pedestrians, missions, save data or the empire-building systems.

The separately generated Meshy house and yacht previews are not imported into this browser build. Their export files are not in the repository, so the browser prototype uses its own temporary geometry for now.

## Technology

- HTML and CSS for the game shell and HUD.
- JavaScript ES modules.
- Three.js loaded from jsDelivr.
- GitHub Actions and GitHub Pages for static hosting.

## Development

The deployment workflow checks the game module with \`node --check\` and publishes the static files on pushes to \`main\`. GitHub Pages must be enabled for the repository with **Settings → Pages → Build and deployment → Source: GitHub Actions** before the first successful publication.
