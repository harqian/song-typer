import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const assetsRoot = path.join(repoRoot, "assets", "midi");
const generatedLibraryPath = path.join(
  repoRoot,
  "src",
  "lib",
  "midi",
  "generated-library.ts"
);

function slugify(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function titleFromFilename(filename) {
  const knownTitles = {
    "fur-elise.mid": "Fur Elise",
    "minuet-in-a-minor-bwv-anh-120.mid": "Minuet in A minor, BWV Anh. 120",
    "prelude-in-c-major-bwv846.mid": "Prelude in C Major, BWV 846"
  };

  if (knownTitles[filename]) {
    return knownTitles[filename];
  }

  return filename
    .replace(/\.mid$/i, "")
    .split(/[-_]+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function readAscii(data, offset, length) {
  return new TextDecoder("ascii").decode(data.subarray(offset, offset + length));
}

function readUint16(data, offset) {
  return (data[offset] << 8) | data[offset + 1];
}

function readUint32(data, offset) {
  return (
    ((data[offset] << 24) |
      (data[offset + 1] << 16) |
      (data[offset + 2] << 8) |
      data[offset + 3]) >>>
    0
  );
}

function readVariableLength(data, offsetRef) {
  let value = 0;

  for (let index = 0; index < 4; index += 1) {
    const byte = data[offsetRef.offset];
    offsetRef.offset += 1;
    value = (value << 7) | (byte & 0x7f);

    if ((byte & 0x80) === 0) {
      return value;
    }
  }

  throw new Error("invalid variable length quantity");
}

function parseMidiFile(sourceFile, data) {
  let offset = 0;

  if (readAscii(data, offset, 4) !== "MThd") {
    throw new Error(`invalid MIDI header in ${sourceFile}`);
  }

  offset += 4;
  const headerLength = readUint32(data, offset);
  offset += 4;

  if (headerLength !== 6) {
    throw new Error(`unexpected MIDI header length ${headerLength} in ${sourceFile}`);
  }

  const format = readUint16(data, offset);
  offset += 2;
  const trackCount = readUint16(data, offset);
  offset += 2;
  const ticksPerQuarterNote = readUint16(data, offset);
  offset += 2;

  if ((ticksPerQuarterNote & 0x8000) !== 0) {
    throw new Error(`SMPTE time division is not supported in ${sourceFile}`);
  }

  let totalNoteCount = 0;
  let durationTicks = 0;

  for (let trackIndex = 0; trackIndex < trackCount; trackIndex += 1) {
    if (readAscii(data, offset, 4) !== "MTrk") {
      throw new Error(`invalid MIDI track header in ${sourceFile}`);
    }

    offset += 4;
    const trackLength = readUint32(data, offset);
    offset += 4;
    const trackData = data.subarray(offset, offset + trackLength);
    offset += trackLength;

    const trackState = { offset: 0 };
    let absoluteTick = 0;
    let runningStatus = null;

    while (trackState.offset < trackData.length) {
      absoluteTick += readVariableLength(trackData, trackState);
      const statusOrData = trackData[trackState.offset];

      if (statusOrData === undefined) {
        throw new Error("unexpected end of track data");
      }

      let statusByte = statusOrData;

      if ((statusOrData & 0x80) !== 0) {
        runningStatus = statusOrData;
        trackState.offset += 1;
      } else if (runningStatus !== null) {
        statusByte = runningStatus;
      } else {
        throw new Error("running status encountered before a status byte");
      }

      if (statusByte === 0xff) {
        const metaType = trackData[trackState.offset];
        trackState.offset += 1;
        const length = readVariableLength(trackData, trackState);
        trackState.offset += length;

        if (metaType === 0x2f) {
          break;
        }

        continue;
      }

      if (statusByte === 0xf0 || statusByte === 0xf7) {
        const length = readVariableLength(trackData, trackState);
        trackState.offset += length;
        runningStatus = null;
        continue;
      }

      const eventType = statusByte >> 4;
      if (statusOrData === statusByte) {
        trackState.offset += 1;
      }

      if (eventType === 0x8 || eventType === 0x9) {
        const velocity = trackData[trackState.offset];
        trackState.offset += 1;

        if (eventType === 0x9 && velocity > 0) {
          totalNoteCount += 1;
        }

        continue;
      }

      if (eventType === 0xa || eventType === 0xb || eventType === 0xe) {
        trackState.offset += 1;
        continue;
      }

      if (eventType === 0xc || eventType === 0xd) {
        continue;
      }

      throw new Error(`unsupported MIDI event type 0x${eventType.toString(16)} in ${sourceFile}`);
    }

    durationTicks = Math.max(durationTicks, absoluteTick);
  }

  return {
    format,
    trackCount,
    ticksPerQuarterNote,
    noteCount: totalNoteCount,
    durationTicks
  };
}

await mkdir(path.dirname(generatedLibraryPath), { recursive: true });

const midiFiles = (await readdir(assetsRoot))
  .filter((filename) => filename.endsWith(".mid"))
  .sort((left, right) => left.localeCompare(right));

if (midiFiles.length === 0) {
  throw new Error("expected at least one bundled MIDI file in assets/midi");
}

const trackDefinitions = [];

for (const filename of midiFiles) {
  const filePath = path.join(assetsRoot, filename);
  const bytes = new Uint8Array(await readFile(filePath));
  const parsed = parseMidiFile(filename, bytes);
  const title = titleFromFilename(filename);

  trackDefinitions.push({
    id: slugify(title),
    title,
    assetPath: `assets/midi/${filename}`,
    sourceFile: filename,
    noteCount: parsed.noteCount,
    durationTicks: parsed.durationTicks,
    importMetadata: {
      sourceFile: filename,
      format: parsed.format,
      trackCount: parsed.trackCount,
      ticksPerQuarterNote: parsed.ticksPerQuarterNote
    }
  });
}

const fileContents = `import type { MidiTrackDefinition } from "./types.js";

export const midiTrackCatalog: MidiTrackDefinition[] = ${JSON.stringify(trackDefinitions, null, 2)};
`;

await writeFile(generatedLibraryPath, fileContents);
