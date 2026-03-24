export type NoteId = number;

export type PlayableNoteEvent = {
  noteId: NoteId;
  velocity: number;
  startTick: number;
  durationTicks: number;
  channel: number;
  sourceTrackIndex: number;
  order: number;
};

export type MidiImportMetadata = {
  sourceFile: string;
  format: number;
  trackCount: number;
  ticksPerQuarterNote: number;
};

export type MidiTrackDefinition = {
  id: string;
  title: string;
  assetPath: string;
  sourceFile: string;
  noteCount: number;
  durationTicks: number;
  importMetadata: MidiImportMetadata;
};

export type ParsedMidiTrack = {
  definition: MidiTrackDefinition;
  noteEvents: PlayableNoteEvent[];
};
