import type { NoteId } from "../lib/midi/types.js";

type AudioEngineState = {
  context: AudioContext;
  masterGain: GainNode;
};

let audioEngineStatePromise: Promise<AudioEngineState> | null = null;

function logAudio(message: string, details?: unknown): void {
  if (details === undefined) {
    console.log(`[song-typer][audio] ${message}`);
    return;
  }

  console.log(`[song-typer][audio] ${message}`, details);
}

function noteIdToFrequency(noteId: NoteId): number {
  return 440 * 2 ** ((noteId - 69) / 12);
}

async function ensureAudioEngineState(): Promise<AudioEngineState> {
  if (audioEngineStatePromise) {
    return audioEngineStatePromise;
  }

  audioEngineStatePromise = Promise.resolve().then(async () => {
    logAudio("creating audio context");
    const context = new AudioContext();
    const masterGain = context.createGain();
    masterGain.gain.value = 0.4;
    masterGain.connect(context.destination);
    logAudio("resuming audio context", { state: context.state });
    await context.resume();
    logAudio("audio context ready", { state: context.state });

    return {
      context,
      masterGain
    };
  });

  return audioEngineStatePromise;
}

export async function playNote(noteId: NoteId, velocity: number, volume: number): Promise<void> {
  const state = await ensureAudioEngineState();
  const now = state.context.currentTime;
  const voiceGain = state.context.createGain();
  const oscillator = state.context.createOscillator();
  const normalizedVelocity = Math.min(Math.max(velocity / 127, 0.05), 1);
  const normalizedVolume = Math.min(Math.max(volume, 0), 1);

  logAudio("playing note", {
    noteId,
    velocity,
    volume: normalizedVolume,
    contextState: state.context.state
  });

  state.masterGain.gain.setValueAtTime(normalizedVolume, now);

  oscillator.type = "triangle";
  oscillator.frequency.setValueAtTime(noteIdToFrequency(noteId), now);

  voiceGain.gain.setValueAtTime(0.0001, now);
  voiceGain.gain.exponentialRampToValueAtTime(0.18 * normalizedVelocity, now + 0.02);
  voiceGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);

  oscillator.connect(voiceGain);
  voiceGain.connect(state.masterGain);

  oscillator.start(now);
  oscillator.stop(now + 0.42);
  logAudio("scheduled oscillator", {
    frequency: noteIdToFrequency(noteId),
    startedAt: now,
    stoppedAt: now + 0.42
  });
}
