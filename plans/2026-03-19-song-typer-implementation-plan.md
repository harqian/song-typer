# Song Typer Implementation Plan

## Overview

build a richer Firefox extension that turns normal typing into sequential notes from bundled MIDI files. each eligible keystroke advances the currently selected MIDI track by one note event, with shared progression across tabs, adjustable volume, track selection, and the ability to enable or disable playback per site.

this plan assumes a greenfield implementation in `/Users/hq/code/song-typer` targeting Firefox WebExtensions Manifest V3. keystrokes are only counted when the user types in editable targets (`input`, `textarea`, or `contenteditable`) and password fields are explicitly excluded. the extension will not curate or hand-author music data; it will bundle a larger library of downloaded MIDI files and derive playback sequences directly from those files.

## Current State Analysis

the repository is currently empty, so there is no existing architecture, manifest, asset pipeline, or test harness to extend. this makes the main planning task architectural rather than migratory.

key platform constraints discovered during research:

- Firefox Manifest V3 does not use service workers for background logic in the same way Chromium does, so the extension should use a background page/script model for long-lived state and audio playback.
- content scripts can observe keyboard events on regular web pages, but not on privileged Firefox pages such as `about:*`, add-on pages, or other restricted contexts.
- extension settings should use `browser.storage.local`.
- packaged local assets are the simplest compliant approach under extension CSP, so downloaded MIDI files and any instrument samples should ship with the extension bundle.

## Desired End State

after implementation, the extension should:

- install as a temporary Firefox add-on in development and as a packaged extension in distribution
- inject a content script on supported pages that detects eligible typing events only in editable controls
- send a lightweight playback request to the background script for each accepted keystroke
- maintain a shared note cursor per selected MIDI track so typing in any tab advances the same sequence
- parse bundled MIDI files into playable note events and render them with an extension-owned playback engine
- provide a toolbar popup for quick enable/disable, volume, active track, and per-site mute state
- provide an options page for track library management and richer preferences
- persist settings and track position state across browser restarts

verification of the end state:

- load the extension in Firefox and confirm typing in an editable field plays sequential notes
- confirm typing in password fields and non-editable elements does not play audio
- confirm switching tabs continues the same track progression
- confirm popup controls immediately affect playback behavior
- confirm settings survive Firefox restart

### Key Discoveries

- repo baseline: `/Users/hq/code/song-typer` contains no files, so all paths below are planned additions rather than modifications
- Firefox MV3 background architecture should favor a persistent background script for shared playback state and sequencing logic
- content-script capture and background playback should be separated so page contexts never own authoritative note state
- extension settings and per-site preferences should be persisted through `browser.storage.local`
- the music source should be treated as imported content assets rather than curated in code

## What We're NOT Doing

- no Chrome support in the first implementation
- no cloud sync, account system, or remote music library
- no recording or inspection of typed characters; only keystroke eligibility is used to trigger note advancement
- no playback on password fields or privileged Firefox pages
- no user-facing MIDI import flow in v1; tracks are bundled at build time
- no hand-authored or musicologically curated arrangements
- no full DAW-quality synthesis; straightforward MIDI-note rendering is sufficient
- no global OS-wide keyboard capture outside the browser

## Implementation Approach

the extension should use a three-part architecture:

1. content scripts detect eligible keystrokes and send compact playback messages
2. a background script owns settings cache, per-track sequence state, MIDI parsing results, and audio playback orchestration
3. popup and options pages edit persisted settings and show the current extension state

this split keeps sequencing deterministic, avoids duplicated state across tabs, and makes the richer controls tractable. the music library should come from downloaded MIDI assets bundled with the extension. a build or startup parsing step should transform MIDI tracks into ordered note events and metadata, then the audio engine should render those events through a simple extension-owned instrument layer.

## Phase 1: Scaffold The Extension

### Overview

create the extension skeleton, development scripts, and baseline manifest so later phases land on a stable foundation.

### Changes Required

#### 1. project metadata and tooling
**File**: `package.json`
**Changes**: define scripts for build, lint, typecheck, test, and packaging. choose a minimal TypeScript-based toolchain and avoid adding framework complexity unless it reduces extension friction.

```json
{
  "scripts": {
    "build": "tsc && node scripts/build.mjs",
    "lint": "eslint .",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "package": "node scripts/package.mjs"
  }
}
```

#### 2. TypeScript and lint configuration
**File**: `tsconfig.json`
**Changes**: configure separate compilation targets for background, content, popup, and options entrypoints.

**File**: `eslint.config.js`
**Changes**: add repo-wide lint rules suitable for extension scripts and browser APIs.

#### 3. extension manifest and static shell
**File**: `src/manifest.json`
**Changes**: declare MV3 metadata, permissions, host permissions, background script, popup, options page, icons, and content script matches.

```json
{
  "manifest_version": 3,
  "name": "song typer",
  "permissions": ["storage"],
  "host_permissions": ["<all_urls>"],
  "background": {
    "scripts": ["background.js"]
  },
  "action": {
    "default_popup": "popup.html"
  },
  "options_ui": {
    "page": "options.html",
    "open_in_tab": true
  },
  "content_scripts": [
    {
      "matches": ["<all_urls>"],
      "js": ["content.js"],
      "run_at": "document_start"
    }
  ]
}
```

#### 4. source tree and build output conventions
**File**: `src/background/index.ts`
**Changes**: create background entrypoint placeholder.

**File**: `src/content/index.ts`
**Changes**: create content script entrypoint placeholder.

**File**: `src/popup/index.ts`
**Changes**: create popup entrypoint placeholder.

**File**: `src/options/index.ts`
**Changes**: create options entrypoint placeholder.

**File**: `scripts/build.mjs`
**Changes**: copy manifest, html, styles, and audio assets into `dist/`.

### Success Criteria

#### Automated Verification
- [x] `npm install` completes
- [x] `npm run build` produces a loadable `dist/` directory
- [x] `npm run typecheck` passes
- [x] `npm run lint` passes

#### Manual Verification
- [ ] Firefox loads `dist/` as a temporary add-on without manifest errors
- [ ] the toolbar button appears
- [ ] popup and options page open successfully, even if still skeletal

**Implementation Note**: after completing this phase and all automated verification passes, pause for manual confirmation before Phase 2.

---

## Phase 2: Define State, Settings, And MIDI Library Data

### Overview

introduce the core domain model for MIDI tracks, playback state, import metadata, and persisted preferences.

### Changes Required

#### 1. settings schema and storage wrapper
**File**: `src/lib/settings.ts`
**Changes**: define the canonical settings schema, storage keys, serialization, and load/save helpers. include versioning so the schema can evolve.

```ts
export type ExtensionSettings = {
  enabled: boolean
  volume: number
  selectedTrackId: string
  mutedHosts: string[]
}
```

#### 2. MIDI track definitions
**File**: `src/lib/midi/types.ts`
**Changes**: define `MidiTrackDefinition`, `PlayableNoteEvent`, import metadata, and note identifiers.

**File**: `src/lib/midi/library.ts`
**Changes**: export the bundled MIDI track catalog discovered from the assets directory.

**File**: `assets/midi/*.mid`
**Changes**: store downloaded MIDI files that will ship with the extension.

**File**: `scripts/build-midi-index.mjs`
**Changes**: enumerate bundled MIDI assets and emit a machine-readable track index consumed by the extension.

**File**: `src/lib/midi/parser.ts`
**Changes**: parse MIDI data into ordered note events suitable for keystroke-by-keystroke playback.

#### 3. runtime state model
**File**: `src/lib/state.ts`
**Changes**: define background-owned runtime state, including current note index per track, parsed MIDI caches, and cached settings.

#### 4. message contracts
**File**: `src/lib/messages.ts`
**Changes**: define typed message payloads for content-to-background playback requests and UI-to-background settings updates.

### Success Criteria

#### Automated Verification
- [x] unit tests cover settings load/save and schema defaults
- [x] unit tests validate MIDI library shape and parsed note sequence integrity
- [x] `npm run test` passes
- [x] `npm run typecheck` passes

#### Manual Verification
- [ ] a temporary debug page or console log can show that settings load correctly from storage
- [ ] invalid MIDI assets fail fast during tests or build

**Implementation Note**: after completing this phase and all automated verification passes, pause for manual confirmation before Phase 3.

---

## Phase 3: Capture Eligible Typing In Content Scripts

### Overview

implement DOM-side event filtering so only meaningful typing actions trigger playback requests.

### Changes Required

#### 1. editable-target detection
**File**: `src/content/editable-targets.ts`
**Changes**: add helpers to determine whether an event target is an eligible text-entry surface. exclude:

- `input[type="password"]`
- disabled or readonly inputs
- non-editable elements
- pages or hosts muted by settings

#### 2. keyboard event filtering
**File**: `src/content/index.ts`
**Changes**: register `keydown` listeners and reject events that should not advance the current track, such as:

- modifier-only keys
- browser shortcut combinations (`meta`, `ctrl`, `alt`)
- IME composition events
- repeated keydown events if they would feel unnatural

accepted events should send a compact message:

```ts
{
  type: "play-next-note",
  host: window.location.host
}
```

#### 3. settings hydration in page context
**File**: `src/content/settings-cache.ts`
**Changes**: cache the minimal settings needed for host mute and global enable checks, refreshing from background or storage when changed.

### Success Criteria

#### Automated Verification
- [x] unit tests cover editable target detection
- [x] unit tests cover keyboard filtering edge cases
- [x] `npm run test` passes

#### Manual Verification
- [ ] typing in a normal text input sends playback messages
- [ ] typing in a password field does nothing
- [ ] pressing shortcuts like `Cmd+L`, `Ctrl+K`, or `Ctrl+C` does nothing
- [ ] typing in a `contenteditable` editor works

**Implementation Note**: after completing this phase and all automated verification passes, pause for manual confirmation before Phase 4.

---

## Phase 4: Build The Background Audio Engine And Sequencer

### Overview

implement the background-owned playback engine that receives trigger messages, advances note cursors, and plays parsed MIDI note events with volume control.

### Changes Required

#### 1. asset and rendering strategy
**File**: `assets/midi/*.mid`
**Changes**: bundle a larger set of downloaded MIDI files.

**File**: `assets/audio/instrument/*.mp3` or `*.wav`
**Changes**: add a minimal note sample set or other simple instrument assets needed to render parsed MIDI note events.

#### 2. audio loading and playback
**File**: `src/background/audio-engine.ts`
**Changes**: initialize `AudioContext`, preload instrument buffers if needed, map MIDI note identifiers to rendered output, and expose `playNote(noteId, velocity, volume)`.

```ts
export async function playNote(noteId: NoteId, velocity: number, volume: number): Promise<void>
```

the engine should:

- lazily initialize on the first user-triggered playback request
- cache decoded audio buffers
- use a `GainNode` for master volume
- avoid overlapping decode work for the same sample

#### 3. MIDI sequence advancement
**File**: `src/background/sequencer.ts`
**Changes**: maintain a cursor per track and expose functions to fetch the next playable note event and wrap when the track ends.

#### 4. background message handling
**File**: `src/background/index.ts`
**Changes**: receive messages from content scripts and popup/options pages, validate them, apply settings checks, and invoke sequencer + audio engine.

#### 5. host mute and enable logic
**File**: `src/background/permissions.ts`
**Changes**: centralize decisions about whether a playback request should be honored for a given host.

### Success Criteria

#### Automated Verification
- [x] unit tests cover sequencer advancement and wraparound
- [x] unit tests cover settings-gated playback decisions
- [x] build confirms all referenced MIDI and instrument assets exist
- [x] `npm run test` passes

#### Manual Verification
- [ ] typing in an eligible field plays audible piano notes
- [ ] notes advance in the expected order for the selected track
- [ ] changing tabs continues the same sequence rather than restarting per tab
- [ ] lowering popup volume reduces output immediately
- [ ] reloading a tab does not reset global track progression

**Implementation Note**: after completing this phase and all automated verification passes, pause for manual confirmation before Phase 5.

---

## Phase 5: Build Popup And Options Experiences

### Overview

create the control surfaces that make the richer feature usable in daily browsing.

### Changes Required

#### 1. popup UI for quick controls
**File**: `src/popup/index.ts`
**Changes**: render a compact control panel with:

- global enable/disable toggle
- current track selector
- master volume slider
- current host mute/unmute toggle
- current playback status preview

**File**: `src/popup/popup.html`
**Changes**: define popup markup.

**File**: `src/popup/popup.css`
**Changes**: style for a compact, clear control surface.

#### 2. options page for richer settings
**File**: `src/options/index.ts`
**Changes**: render a fuller settings page with:

- bundled MIDI track list and source filenames
- preview/test playback button
- host mute list management
- reset progression button

**File**: `src/options/options.html`
**Changes**: define options page markup.

**File**: `src/options/options.css`
**Changes**: style the settings view.

#### 3. shared UI state utilities
**File**: `src/lib/ui-state.ts`
**Changes**: add helpers for loading/saving settings, subscribing to updates, and rendering current host information into popup state.

### Success Criteria

#### Automated Verification
- [x] unit tests cover settings update flows where practical
- [x] `npm run build` includes popup and options assets
- [x] `npm run typecheck` passes

#### Manual Verification
- [ ] popup opens and reflects the current host
- [ ] toggling extension enable immediately affects typing behavior
- [ ] muting the current host stops playback on that host only
- [ ] selecting another track changes the note sequence
- [ ] reset progression restarts the selected track from its first note

**Implementation Note**: after completing this phase and all automated verification passes, pause for manual confirmation before Phase 6.

---

## Phase 6: Harden Packaging, Tests, And Developer Workflow

### Overview

finish the project with packaging, regression coverage, and clear local verification flows.

### Changes Required

#### 1. integration-oriented test coverage
**File**: `tests/background/sequencer.test.ts`
**Changes**: cover note progression behavior.

**File**: `tests/content/filtering.test.ts`
**Changes**: cover content-side eligibility decisions.

**File**: `tests/settings/storage.test.ts`
**Changes**: cover persistence and schema evolution.

#### 2. packaging scripts
**File**: `scripts/package.mjs`
**Changes**: zip `dist/` into a distributable artifact for manual Firefox loading.

#### 3. developer documentation
**File**: `README.md`
**Changes**: document install, build, load-in-Firefox, and verification steps.

### Success Criteria

#### Automated Verification
- [x] `npm run lint` passes
- [x] `npm run typecheck` passes
- [x] `npm run test` passes
- [x] `npm run build` passes
- [x] `npm run package` produces a distributable archive

#### Manual Verification
- [ ] a fresh Firefox temporary install from the packaged build works
- [ ] the documented setup steps are sufficient for another engineer to reproduce the environment
- [ ] no obvious regressions are found in normal browsing after enabling and disabling the extension repeatedly

**Implementation Note**: after completing this phase and all automated verification passes, the feature is ready for final acceptance testing.

---

## Testing Strategy

### Unit Tests

- settings serialization, persistence, and schema migration behavior
- MIDI-library validation: required metadata, parsable files, non-empty playable note sequences
- sequencer progression, wraparound, and reset behavior
- keyboard filtering: modifiers, shortcuts, repeats, composition, password-field exclusion
- host mute and enable decision logic

### Integration Tests

- content script sends `play-next-note` messages only for eligible typing events
- background handles a playback request end-to-end and advances the selected track
- popup changes propagate into storage and affect background playback state

### Manual Testing Steps

1. load the extension as a temporary Firefox add-on from `dist/`
2. open a page with a regular text input and type several characters; confirm audible sequential notes
3. open a second tab with another text input and type; confirm the same track continues rather than restarting
4. type into a password input; confirm no audio plays
5. toggle mute for the current host in the popup; confirm playback stops only on that host
6. switch tracks in the popup or options page; confirm subsequent notes come from the new track
7. restart Firefox and confirm selected track, volume, host mute list, and progression state persist

## Performance Considerations

- avoid parsing every bundled MIDI file eagerly if the library becomes large; parse on demand or cache parsed output
- decode audio buffers once and cache them in the background script
- keep content-script messages minimal to avoid overhead on frequent typing
- avoid expensive DOM inspection beyond checking the nearest editable target
- clamp volume changes in the audio engine to prevent clipping

## Migration Notes

there is no existing implementation to migrate. the only future-facing migration concern is settings schema versioning, which should be built into `src/lib/settings.ts` from the start so later releases can evolve storage safely.

## References

- plan target: `plans/2026-03-19-song-typer-implementation-plan.md`
- Firefox extension anatomy: https://developer.mozilla.org/en-US/Add-ons/WebExtensions/Anatomy_of_a_WebExtension
- Firefox `background` manifest key: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/background
- Firefox content scripts: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Content_scripts
- Firefox storage API: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/storage
- Firefox MV3 content security policy: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/content_security_policy
- Web Audio API best practices: https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Best_practices
