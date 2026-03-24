import type { ExtensionSettings } from "./settings.js";
import type { ParsedMidiTrack } from "./midi/types.js";

export type RuntimeState = {
  settings: ExtensionSettings;
  parsedTracksById: Map<string, ParsedMidiTrack>;
  parsedTrackLoadsById: Map<string, Promise<ParsedMidiTrack>>;
  currentNoteIndexByTrackId: Map<string, number>;
};

export function createRuntimeState(settings: ExtensionSettings): RuntimeState {
  return {
    settings,
    parsedTracksById: new Map(),
    parsedTrackLoadsById: new Map(),
    currentNoteIndexByTrackId: new Map()
  };
}
