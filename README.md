# ADRIA BAY

ADRIA BAY is a fictional Dalmatian coastal open-world game inspired by the character of Split, Vodice and Tribunj. The current repository is an early Unity source prototype, not a finished game or a complete standalone Unity Hub project yet.

## Current world blockout

The runtime bootstrap creates a first connected coastal region with:

- A large mainland, three smaller islands and a surrounding Adriatic sea.
- A curved coastal ring road, a central boulevard and a hillside route.
- Three distinct settlement styles: a stone old town, a modern city district and a small fishing village.
- A coastal resort area, a quieter luxury-villa cove, beaches and a simple marina with wooden piers.
- Mediterranean pine vegetation and a warm coastal lighting setup.

The geometry is deliberately a greybox. Buildings, trees, roads, beaches and piers are procedural placeholders. They are not final art assets.

## Getting the prototype running

1. Create or open a Unity 3D project.
2. Put `Assets/Scripts/AdriaBayBootstrap.cs` into that project's `Assets/Scripts` folder.
3. Open a scene and press Play. The script creates the world automatically when the scene starts.

This repository currently does not include Unity's `ProjectSettings`, `Packages`, a saved scene, player controller or vehicle controller. Those need to be added before this becomes a complete, directly openable Unity project.

## Current limitations

- No drivable car or player controller yet.
- No final collision-tested road network or playable mission system yet.
- Meshy house and yacht previews have been generated separately, but their exported model files are not included in this repository.
- The marina contains procedural dock placeholders; the yacht model still needs an approved texture/export step before it can be imported.
- The map has not yet been opened and play-tested in the Unity Editor in this session.

## Next development order

1. Turn the blockout into a saved Unity project and scene.
2. Add a third-person player and a basic drivable test car.
3. Refine terrain, coastlines and road junctions after an in-engine visual check.
4. Import approved Meshy assets and replace the procedural placeholders.
5. Build the first driving route and a small story mission.
