# song typer

**[install from Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/song-typer/)**

song typer is a Firefox WebExtension that turns eligible typing events into sequential notes from bundled MIDI files. the background script owns the shared note cursor, so typing in any tab advances the same selected track.

![song typer popup](song_typer.png)

## requirements

- Node.js 22+
- npm
- Firefox Developer Edition or Firefox with temporary add-on loading enabled

## local setup

```bash
npm install
```

## development commands

```bash
npm run build
npm run typecheck
npm run lint
npm run test
npm run package
```

`npm run build` regenerates the MIDI catalog, bundles the extension entrypoints with esbuild, and writes the Firefox-loadable extension to `dist/`.

`npm run package` rebuilds the extension and writes `web-ext-artifacts/song-typer.xpi`.

## load in Firefox

1. run `npm run build`
2. open `about:debugging#/runtime/this-firefox`
3. choose `Load Temporary Add-on...`
4. select `/Users/hq/code/song-typer/dist/manifest.json`

for unsigned local builds, use `about:debugging` temporary loading. a packaged `.xpi` loaded through the normal `about:addons` install flow may still be rejected on standard Firefox builds unless it is signed.

## manual verification checklist

1. open a page with a regular text input and type; confirm audible notes play in sequence
2. type in a password field; confirm no audio plays
3. open a second tab and keep typing; confirm the sequence continues instead of restarting
4. open the popup and verify enable, volume, track selection, and host mute controls
5. open the options page and verify preview, reset progression, and muted-host management
6. run `npm run package`, load the generated `.xpi` as a temporary add-on or use a signed build, and confirm it behaves the same

## project layout

- `src/background` holds playback, sequencing, and runtime message handling
- `src/content` filters editable typing events before forwarding playback requests
- `src/lib` contains shared settings, MIDI parsing, messages, and UI state helpers
- `src/popup` and `src/options` render the extension control surfaces
- `assets/midi` holds the bundled demo MIDI files
