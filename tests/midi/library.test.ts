import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { bundledMidiTracks } from "../../src/lib/midi/library.js";
import { parseMidiFile } from "../../src/lib/midi/parser.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

describe("bundled MIDI library", () => {
  it("exposes a non-empty catalog with stable metadata", () => {
    expect(bundledMidiTracks.length).toBeGreaterThan(0);

    for (const track of bundledMidiTracks) {
      expect(track.id).toMatch(/^[a-z0-9-]+$/);
      expect(track.title.length).toBeGreaterThan(0);
      expect(track.assetPath.endsWith(".mid")).toBe(true);
      expect(track.noteCount).toBeGreaterThan(0);
      expect(track.durationTicks).toBeGreaterThan(0);
      expect(track.importMetadata.ticksPerQuarterNote).toBeGreaterThan(0);
    }
  });

  it("parses each bundled asset into the indexed note sequence", async () => {
    for (const track of bundledMidiTracks) {
      const bytes = new Uint8Array(
        await readFile(path.join(repoRoot, track.assetPath))
      );
      const parsed = parseMidiFile(track.sourceFile, bytes);

      expect(parsed.noteEvents.length).toBe(track.noteCount);
      expect(parsed.durationTicks).toBe(track.durationTicks);
      expect(parsed.metadata).toEqual(track.importMetadata);
      expect(parsed.noteEvents[0]?.durationTicks).toBeGreaterThan(0);
    }
  });

  it("fails fast on invalid MIDI bytes", () => {
    const invalid = new Uint8Array([0x00, 0x01, 0x02, 0x03]);

    expect(() => parseMidiFile("broken.mid", invalid)).toThrow(/invalid MIDI header/);
  });
});
