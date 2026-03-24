import {
  isLoadSettingsMessage,
  isPlayNextNoteMessage,
  isPreviewTrackMessage,
  isResetProgressionMessage,
  isUpdateSettingsMessage
} from "../lib/messages.js";
import { createRuntimeState } from "../lib/state.js";
import { loadSettings, saveSettings } from "../lib/settings.js";
import { playNote } from "./audio-engine.js";
import { shouldHonorPlaybackRequest } from "./permissions.js";
import { getNextPlayableNote, resetTrackProgression } from "./sequencer.js";

const runtimeStatePromise = loadSettings().then((settings) => createRuntimeState(settings));

function logBackground(message: string, details?: unknown): void {
  if (details === undefined) {
    console.log(`[song-typer][background] ${message}`);
    return;
  }

  console.log(`[song-typer][background] ${message}`, details);
}

runtimeStatePromise.then((state) => {
  logBackground("runtime state initialized", {
    selectedTrackId: state.settings.selectedTrackId,
    enabled: state.settings.enabled,
    volume: state.settings.volume,
    mutedHosts: state.settings.mutedHosts
  });
});

browser.runtime.onMessage.addListener((message) => {
  logBackground("received runtime message", message);

  if (isPlayNextNoteMessage(message)) {
    return handlePlayNextNote(message.host)
      .then(() => undefined)
      .catch((error) => {
        console.error("[song-typer][background] play-next-note failed", error);
      });
  }

  if (isLoadSettingsMessage(message)) {
    return runtimeStatePromise.then((state) => ({
      type: "settings-loaded" as const,
      settings: state.settings
    }));
  }

  if (isUpdateSettingsMessage(message)) {
    return handleSettingsUpdate(message.settings)
      .then((settings) => ({
        type: "settings-loaded" as const,
        settings
      }))
      .catch((error) => {
        console.error("[song-typer][background] settings update failed", error);
        throw error;
      });
  }

  if (isResetProgressionMessage(message)) {
    return runtimeStatePromise.then((state) => {
      resetTrackProgression(state, message.trackId);
      return undefined;
    });
  }

  if (isPreviewTrackMessage(message)) {
    return handlePreviewTrack(message.trackId)
      .then(() => undefined)
      .catch((error) => {
        console.error("[song-typer][background] preview failed", error);
      });
  }

  return false;
});

async function handlePlayNextNote(host: string): Promise<void> {
  const runtimeState = await runtimeStatePromise;
  logBackground("handling play-next-note", {
    host,
    selectedTrackId: runtimeState.settings.selectedTrackId
  });

  if (!shouldHonorPlaybackRequest(runtimeState.settings, host)) {
    logBackground("playback request denied by settings", {
      host,
      enabled: runtimeState.settings.enabled,
      mutedHosts: runtimeState.settings.mutedHosts
    });
    return;
  }

  const noteEvent = await getNextPlayableNote(runtimeState, runtimeState.settings.selectedTrackId);
  logBackground("dispatching note to audio engine", noteEvent);
  await playNote(noteEvent.noteId, noteEvent.velocity, runtimeState.settings.volume);
}

async function handleSettingsUpdate(nextSettings: Awaited<ReturnType<typeof loadSettings>>): Promise<Awaited<ReturnType<typeof loadSettings>>> {
  const runtimeState = await runtimeStatePromise;
  const savedSettings = await saveSettings(nextSettings);
  runtimeState.settings = savedSettings;
  logBackground("settings updated", savedSettings);
  return savedSettings;
}

async function handlePreviewTrack(trackId?: string): Promise<void> {
  const runtimeState = await runtimeStatePromise;
  const resolvedTrackId = trackId ?? runtimeState.settings.selectedTrackId;
  logBackground("previewing track", {
    trackId: resolvedTrackId,
    volume: runtimeState.settings.volume
  });
  const noteEvent = await getNextPlayableNote(runtimeState, resolvedTrackId);
  await playNote(noteEvent.noteId, noteEvent.velocity, runtimeState.settings.volume);
}
