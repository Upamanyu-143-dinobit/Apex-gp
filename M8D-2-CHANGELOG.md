# Project Apex M8d-2 — Track Editor Usability & Import/Storage Hardening

This pass builds on the existing M8d-1 editor.

## Changes
- Added a Fit Track viewport action that centers and frames the full centerline.
- Added a visible selected-point counter and previous/next point controls.
- Added mouse-wheel zoom and bounded zoom levels.
- Added a subtle 50 m map grid for scale/orientation.
- Added editor keyboard shortcuts: Ctrl/Cmd+Z undo, Ctrl/Cmd+Shift+Z redo, Ctrl/Cmd+Y redo, Delete/Backspace delete point, +/- zoom, F fit track, Left/Right select points.
- Limited map-created control points to the existing 80-point validation cap.
- Improved JSON import to preserve compatible imported track settings instead of importing only name/description/centerline; assigns a fresh local custom ID.
- Hardened browser track storage parsing and surfaced storage write failures without silently losing saved data.
- Added additional track metadata/default-width validation feedback.

## Files changed
- `js/editor/editor.js`
- `js/editor/store.js`

## Validation
- JavaScript syntax checks passed with Node for both changed files and the route module.
- This ZIP has not been tested in a live Babylon.js browser session; please test editor interactions, import/export, save/load, preview and test drive in the artifact.
