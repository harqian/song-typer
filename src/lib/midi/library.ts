import { midiTrackCatalog } from "./generated-library.js";
import type { MidiTrackDefinition } from "./types.js";

export const bundledMidiTracks: MidiTrackDefinition[] = midiTrackCatalog;

export function getTrackDefinition(trackId: string): MidiTrackDefinition {
  const track = bundledMidiTracks.find((candidate) => candidate.id === trackId);

  if (!track) {
    throw new Error(`unknown MIDI track: ${trackId}`);
  }

  return track;
}
