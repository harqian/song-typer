import { getTrackDefinition } from "../lib/midi/library.js";
import { parseMidiFile } from "../lib/midi/parser.js";
import type { ParsedMidiTrack, PlayableNoteEvent } from "../lib/midi/types.js";
import type { RuntimeState } from "../lib/state.js";

export type ParsedTrackLoader = (trackId: string) => Promise<ParsedMidiTrack>;

function logSequencer(message: string, details?: unknown): void {
  if (details === undefined) {
    console.log(`[song-typer][sequencer] ${message}`);
    return;
  }

  console.log(`[song-typer][sequencer] ${message}`, details);
}

async function fetchTrackBytes(assetPath: string): Promise<Uint8Array> {
  logSequencer("loading MIDI asset", { assetPath });
  const response = await fetch(browser.runtime.getURL(assetPath));

  if (!response.ok) {
    throw new Error(`failed to load MIDI asset: ${assetPath}`);
  }

  const bytes = new Uint8Array(await response.arrayBuffer());
  logSequencer("loaded MIDI asset", { assetPath, byteLength: bytes.byteLength });
  return bytes;
}

export async function loadParsedTrack(trackId: string): Promise<ParsedMidiTrack> {
  const definition = getTrackDefinition(trackId);
  const bytes = await fetchTrackBytes(definition.assetPath);
  const parsed = parseMidiFile(definition.sourceFile, bytes);
  logSequencer("parsed track", {
    trackId,
    sourceFile: definition.sourceFile,
    noteCount: parsed.noteEvents.length
  });

  return {
    definition,
    noteEvents: parsed.noteEvents
  };
}

export async function ensureParsedTrack(
  state: RuntimeState,
  trackId: string,
  loader: ParsedTrackLoader = loadParsedTrack
): Promise<ParsedMidiTrack> {
  const cachedTrack = state.parsedTracksById.get(trackId);

  if (cachedTrack) {
    logSequencer("using cached parsed track", { trackId });
    return cachedTrack;
  }

  const inFlightLoad = state.parsedTrackLoadsById.get(trackId);

  if (inFlightLoad) {
    logSequencer("awaiting in-flight track load", { trackId });
    return inFlightLoad;
  }

  const load = loader(trackId)
    .then((parsedTrack) => {
      state.parsedTracksById.set(trackId, parsedTrack);
      return parsedTrack;
    })
    .finally(() => {
      state.parsedTrackLoadsById.delete(trackId);
    });

  state.parsedTrackLoadsById.set(trackId, load);
  return load;
}

export async function getNextPlayableNote(
  state: RuntimeState,
  trackId: string,
  loader?: ParsedTrackLoader
): Promise<PlayableNoteEvent> {
  const parsedTrack = await ensureParsedTrack(state, trackId, loader);

  if (parsedTrack.noteEvents.length === 0) {
    throw new Error(`parsed MIDI track ${trackId} does not contain playable notes`);
  }

  const currentIndex = state.currentNoteIndexByTrackId.get(trackId) ?? 0;
  const normalizedIndex = currentIndex % parsedTrack.noteEvents.length;
  const nextIndex = (normalizedIndex + 1) % parsedTrack.noteEvents.length;
  const noteEvent = parsedTrack.noteEvents[normalizedIndex];

  state.currentNoteIndexByTrackId.set(trackId, nextIndex);
  logSequencer("selected next note", {
    trackId,
    currentIndex: normalizedIndex,
    nextIndex,
    noteId: noteEvent.noteId,
    velocity: noteEvent.velocity
  });

  return noteEvent;
}

export function resetTrackProgression(state: RuntimeState, trackId?: string): void {
  if (trackId) {
    state.currentNoteIndexByTrackId.set(trackId, 0);
    return;
  }

  state.currentNoteIndexByTrackId.clear();
}
