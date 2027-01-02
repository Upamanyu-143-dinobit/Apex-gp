# Apex GP — Remastered Edition

A browser-based Formula racing simulator built with HTML5, CSS3, JavaScript and WebGL.

## Features

- 3D Formula racing environments
- Multiple circuits and custom track layouts
- Formula cars and team liveries
- AI drivers
- Vehicle physics and damage simulation
- Weather and rain effects
- Trackside crowds and environments
- ERS and DRS systems
- Engine and racing audio
- Graphics and performance settings
- Mobile-friendly racing controls

## Technologies

- HTML5
- CSS3
- JavaScript
- WebGL
- Three.js

## Repository

https://github.com/Upamanyu-143-dinobit/Apex-gp

## Live Deployment

https://upamanyu-143-dinobit.github.io/Apex-gp/

## Local Deployment (Termux)

```bash
cd /sdcard/project-apex
python3 -m http.server 8000

## Company intro
`assets/splash/intro.mp4` plays once on every page load, before the menu. To replace it, overwrite that file
(H.264 + AAC MP4, with `-movflags +faststart`) or change `data-src` on `#splash` in `index.html`.
The logic is in `js/ui/splash.js`. Browsers that block autoplay with sound start it muted with a "Tap for sound" button.
