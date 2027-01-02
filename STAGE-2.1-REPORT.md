# Stage 2.1: unified track editor

## How it works
`js/editor/workspace.js` owns the shell, shared undo/redo, Save, Import/Export and selection.
`js/editor/viewport3d.js` is an editor-only camera on the game's scene; the racing camera is untouched.
The DRS and grandstand panels keep their editing logic. Save writes the existing browser keys; Export writes one track-config.json.

## Done and tested in headless Chromium (software rendering)
- DRS add, remove, undo, kept across tabs. Grandstand duplicate and edit. Save and "saved" state after reload.
- 3D preview of Monza and a custom circuit. 3D select; move, scale; rotate rejection message.
- Free Camera W and E movement and Escape, with pointer lock stubbed out.
- Driving with Default and AA RealX engines.

## Implemented, not tested
- Real pointer lock, mouse look, Shift, Q, wheel speed, focus loss. The test browser crashed when pointer lock was live: check this first in a normal browser.
- Successful 3D rotate, orbit/pan/zoom by mouse, Top/Side/Focus, Import, Export, panel resize, circuit-switch prompt, resource disposal, narrow screens.
- Values restored after reload were not compared field by field.

## Partial or missing
- 3D editing is drag-based (no gizmo handles); the mesh updates after release. Duplicate and delete are in the inspector.
- Every 3D edit rebuilds the track.
- Built-in circuit points are read-only; duplicate the circuit to change them.
- The reference's "Stands shown" engine switch is not built; AA RealX-only stands are not shown in the preview.
- Environment tab is a placeholder. Performance was not measured.
