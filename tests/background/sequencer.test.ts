import { describe, expect, it, vi } from "vitest";

import { createRuntimeState } from "../../src/lib/state.js";
import { createDefaultSettings } from "../../src/lib/settings.js";
import {
  ensureParsedTrack,
  getNextPlayableNote,
  resetTrackProgression
} from "../../src/background/sequencer.js";

function createParsedTrack(trackId: string) {
  return {
    definition: {
      id: trackId,
      title: "test track",
      assetPath: "assets/midi/test.mid",
      sourceFile: "test.mid",
      noteCount: 2,
      durationTicks: 240,
      importMetadata: {
        sourceFile: "test.mid",
        format: 0,
        trackCount: 1,
        ticksPerQuarterNote: 480
      }
    },
    noteEvents: [
      {
        noteId: 60,
        velocity: 100,
        startTick: 0,
        durationTicks: 120,
        channel: 0,
        sourceTrackIndex: 0,
        order: 0
      },
      {
        noteId: 64,
        velocity: 100,
        startTick: 120,
        durationTicks: 120,
        channel: 0,
        sourceTrackIndex: 0,
        order: 1
      }
    ]
  };
}

describe("sequencer", () => {
  it("caches parsed tracks and avoids duplicate loads", async () => {
    const state = createRuntimeState(createDefaultSettings());
    const loader = vi.fn(async (trackId: string) => createParsedTrack(trackId));

    const [first, second] = await Promise.all([
      ensureParsedTrack(state, "ascending-arp", loader),
      ensureParsedTrack(state, "ascending-arp", loader)
    ]);

    expect(first.noteEvents).toHaveLength(2);
    expect(second).toBe(first);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it("advances and wraps note progression per track", async () => {
    const state = createRuntimeState(createDefaultSettings());
    const loader = async (trackId: string) => createParsedTrack(trackId);

    const first = await getNextPlayableNote(state, "ascending-arp", loader);
    const second = await getNextPlayableNote(state, "ascending-arp", loader);
    const wrapped = await getNextPlayableNote(state, "ascending-arp", loader);

    expect(first.noteId).toBe(60);
    expect(second.noteId).toBe(64);
    expect(wrapped.noteId).toBe(60);
  });

  it("can reset progression globally or for a single track", async () => {
    const state = createRuntimeState(createDefaultSettings());
    const loader = async (trackId: string) => createParsedTrack(trackId);

    await getNextPlayableNote(state, "ascending-arp", loader);
    await getNextPlayableNote(state, "descending-bass", loader);

    resetTrackProgression(state, "ascending-arp");
    expect(state.currentNoteIndexByTrackId.get("ascending-arp")).toBe(0);
    expect(state.currentNoteIndexByTrackId.get("descending-bass")).toBe(1);

    resetTrackProgression(state);
    expect(state.currentNoteIndexByTrackId.size).toBe(0);
  });
});
