Currently an extremely simple, but fast desktop audio player made with Tauri, TypeScript, Vite, and Rust. <br>
Uses Lofty for metadata and artwork extraction, and Base64 for image re-encoding.

## Current Features:
- Artwork display
- Audio file & folder selection (including drag-and-drop)
- Play/pause & track navigation
- Volume control
- Seek bar
- Queue & recent playback history
- Shuffle & repeat modes
- Settings (gapless playback, pause when hidden)

## Planned Features:
- Playlists
- Sample rate & bit depth display
- Full metadata display using Lofty

```bash
git clone https://github.com/datamothd/klight.git
cd klight
npm install
```
Development:
```bash
npm run tauri dev
```
Building:
```bash
npm run tauri build
```
