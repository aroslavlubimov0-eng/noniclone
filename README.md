# NoniClone

A physics-based ragdoll parkour game inspired by the supplied reference image. Built with Three.js, cannon-es and Vite. Includes three arenas, keyboard/touch controls, and Electron/Capacitor packaging.

## Run locally

```bash
npm install
npm run dev
```

## Controls

- Space / Let go: release the current grip
- A / Arch: arch the ragdoll
- D / Tuck: tuck the ragdoll
- R: reset the current map
- 1–3: choose a map (and switch maps during a run)

## Builds

- `npm run desktop:dist` — Windows installer and portable EXE (run on Windows).
- `npm run android:build` — Android debug APK (requires Android SDK and Java 17; the Android project is generated automatically on first run).

GitHub Actions also builds Windows and Android packages on pushes to `main` and on manual workflow dispatch. See the Actions artifacts for downloads.
