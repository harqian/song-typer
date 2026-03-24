import type { MidiImportMetadata, PlayableNoteEvent } from "./types.js";

type ParsedTrackChunk = {
  endTick: number;
  noteEvents: PlayableNoteEvent[];
};

type ParsedMidiFile = {
  metadata: MidiImportMetadata;
  noteEvents: PlayableNoteEvent[];
  durationTicks: number;
};

type Reader = {
  offset: number;
  data: Uint8Array;
};

type PendingNote = {
  startTick: number;
  velocity: number;
  order: number;
};

function readAscii(reader: Reader, length: number): string {
  const slice = reader.data.subarray(reader.offset, reader.offset + length);
  reader.offset += length;
  return new TextDecoder("ascii").decode(slice);
}

function readUint16(reader: Reader): number {
  const value = (reader.data[reader.offset] << 8) | reader.data[reader.offset + 1];
  reader.offset += 2;
  return value;
}

function readUint32(reader: Reader): number {
  const value =
    (reader.data[reader.offset] << 24) |
    (reader.data[reader.offset + 1] << 16) |
    (reader.data[reader.offset + 2] << 8) |
    reader.data[reader.offset + 3];

  reader.offset += 4;
  return value >>> 0;
}

function readVariableLengthQuantity(reader: Reader): number {
  let value = 0;

  for (let index = 0; index < 4; index += 1) {
    const byte = reader.data[reader.offset];
    reader.offset += 1;
    value = (value << 7) | (byte & 0x7f);

    if ((byte & 0x80) === 0) {
      return value;
    }
  }

  throw new Error("invalid variable length quantity");
}

function pendingKey(channel: number, noteId: number): string {
  return `${channel}:${noteId}`;
}

function parseTrackChunk(trackData: Uint8Array, trackIndex: number, eventOrderOffset: number): ParsedTrackChunk {
  const reader: Reader = { data: trackData, offset: 0 };
  const pendingNotes = new Map<string, PendingNote[]>();
  const noteEvents: PlayableNoteEvent[] = [];
  let absoluteTick = 0;
  let runningStatus: number | null = null;
  let eventOrder = eventOrderOffset;

  while (reader.offset < reader.data.length) {
    absoluteTick += readVariableLengthQuantity(reader);

    const statusOrData = reader.data[reader.offset];

    if (statusOrData === undefined) {
      throw new Error("unexpected end of track data");
    }

    let statusByte = statusOrData;

    if ((statusOrData & 0x80) !== 0) {
      reader.offset += 1;
      runningStatus = statusOrData;
    } else if (runningStatus === null) {
      throw new Error("running status encountered before any status byte");
    } else {
      statusByte = runningStatus;
    }

    if (statusByte === 0xff) {
      const metaType = reader.data[reader.offset];
      reader.offset += 1;
      const length = readVariableLengthQuantity(reader);
      reader.offset += length;

      if (metaType === 0x2f) {
        break;
      }

      continue;
    }

    if (statusByte === 0xf0 || statusByte === 0xf7) {
      const length = readVariableLengthQuantity(reader);
      reader.offset += length;
      runningStatus = null;
      continue;
    }

    const eventType = statusByte >> 4;
    const channel = statusByte & 0x0f;
    const firstDataByte =
      statusOrData === statusByte ? reader.data[reader.offset] : statusOrData;

    if (statusOrData === statusByte) {
      reader.offset += 1;
    }

    if (firstDataByte === undefined) {
      throw new Error("missing MIDI event data byte");
    }

    switch (eventType) {
      case 0x8:
      case 0x9: {
        const secondDataByte = reader.data[reader.offset];
        reader.offset += 1;

        if (secondDataByte === undefined) {
          throw new Error("missing MIDI note velocity byte");
        }

        const key = pendingKey(channel, firstDataByte);
        const activeNotes = pendingNotes.get(key) ?? [];

        if (eventType === 0x9 && secondDataByte > 0) {
          activeNotes.push({
            startTick: absoluteTick,
            velocity: secondDataByte,
            order: eventOrder
          });
          pendingNotes.set(key, activeNotes);
          eventOrder += 1;
          continue;
        }

        const pendingNote = activeNotes.pop();

        if (!pendingNote) {
          continue;
        }

        if (activeNotes.length === 0) {
          pendingNotes.delete(key);
        } else {
          pendingNotes.set(key, activeNotes);
        }

        noteEvents.push({
          noteId: firstDataByte,
          velocity: pendingNote.velocity,
          startTick: pendingNote.startTick,
          durationTicks: Math.max(absoluteTick - pendingNote.startTick, 1),
          channel,
          sourceTrackIndex: trackIndex,
          order: pendingNote.order
        });
        continue;
      }
      case 0xa:
      case 0xb:
      case 0xe:
        reader.offset += 1;
        continue;
      case 0xc:
      case 0xd:
        continue;
      default:
        throw new Error(`unsupported MIDI event type 0x${eventType.toString(16)}`);
    }
  }

  for (const [key, activeNotes] of pendingNotes.entries()) {
    const [channelText, noteText] = key.split(":");
    const channel = Number(channelText);
    const noteId = Number(noteText);

    for (const pendingNote of activeNotes) {
      noteEvents.push({
        noteId,
        velocity: pendingNote.velocity,
        startTick: pendingNote.startTick,
        durationTicks: Math.max(absoluteTick - pendingNote.startTick, 1),
        channel,
        sourceTrackIndex: trackIndex,
        order: pendingNote.order
      });
    }
  }

  return {
    endTick: absoluteTick,
    noteEvents
  };
}

export function parseMidiFile(sourceFile: string, data: Uint8Array): ParsedMidiFile {
  const reader: Reader = { data, offset: 0 };
  const headerId = readAscii(reader, 4);

  if (headerId !== "MThd") {
    throw new Error(`invalid MIDI header in ${sourceFile}`);
  }

  const headerLength = readUint32(reader);

  if (headerLength !== 6) {
    throw new Error(`unexpected MIDI header length ${headerLength} in ${sourceFile}`);
  }

  const format = readUint16(reader);
  const trackCount = readUint16(reader);
  const division = readUint16(reader);

  if ((division & 0x8000) !== 0) {
    throw new Error(`SMPTE time division is not supported in ${sourceFile}`);
  }

  const parsedTrackChunks: ParsedTrackChunk[] = [];
  let eventOrderOffset = 0;

  for (let trackIndex = 0; trackIndex < trackCount; trackIndex += 1) {
    const trackId = readAscii(reader, 4);

    if (trackId !== "MTrk") {
      throw new Error(`invalid MIDI track header in ${sourceFile}`);
    }

    const trackLength = readUint32(reader);
    const trackData = reader.data.subarray(reader.offset, reader.offset + trackLength);
    reader.offset += trackLength;

    const parsedTrack = parseTrackChunk(trackData, trackIndex, eventOrderOffset);
    eventOrderOffset += parsedTrack.noteEvents.length + 1;
    parsedTrackChunks.push(parsedTrack);
  }

  const noteEvents = parsedTrackChunks
    .flatMap((track) => track.noteEvents)
    .sort((left, right) => {
      if (left.startTick !== right.startTick) {
        return left.startTick - right.startTick;
      }

      if (left.sourceTrackIndex !== right.sourceTrackIndex) {
        return left.sourceTrackIndex - right.sourceTrackIndex;
      }

      return left.order - right.order;
    });

  const durationTicks = parsedTrackChunks.reduce(
    (longest, track) => Math.max(longest, track.endTick),
    0
  );

  const metadata: MidiImportMetadata = {
    sourceFile,
    format,
    trackCount,
    ticksPerQuarterNote: division
  };

  return {
    metadata,
    noteEvents,
    durationTicks
  };
}
