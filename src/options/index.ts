import {
  bundledMidiTracks,
  previewTrack,
  requestSettings,
  resetProgression,
  subscribeToSettings,
  updatePartialSettings,
  updateSettings
} from "../lib/ui-state.js";
import type { ExtensionSettings } from "../lib/settings.js";

const optionsRoot = document.querySelector<HTMLElement>("[data-options-root]");

if (!optionsRoot) {
  throw new Error("options root not found");
}

const optionsRootElement = optionsRoot;

let currentSettings: ExtensionSettings | null = null;

function createElement<K extends keyof HTMLElementTagNameMap>(
  tagName: K,
  className?: string,
  textContent?: string
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tagName);

  if (className) {
    element.className = className;
  }

  if (textContent !== undefined) {
    element.textContent = textContent;
  }

  return element;
}

function render(settings: ExtensionSettings): void {
  const grid = createElement("div", "options-grid");

  const librarySection = createElement("section", "options-card");
  const libraryHead = createElement("div", "options-card-head");
  libraryHead.append(createElement("h2", undefined, "library"));
  libraryHead.append(
    createElement("p", undefined, "choose the bundled MIDI file that typing will walk through.")
  );
  librarySection.append(libraryHead);
  const trackList = createElement("div", "track-list");

  for (const track of bundledMidiTracks) {
    const className =
      track.id === settings.selectedTrackId ? "track-row is-selected" : "track-row";
    const trackRow = createElement("label", className);
    const input = createElement("input") as HTMLInputElement;
    input.type = "radio";
    input.name = "selected-track";
    input.value = track.id;
    input.checked = track.id === settings.selectedTrackId;
    const trackCopy = createElement("span", "track-copy");
    trackCopy.append(createElement("strong", undefined, track.title));
    trackCopy.append(
      createElement("small", undefined, `${track.sourceFile} · ${track.noteCount} notes`)
    );
    trackRow.append(input, trackCopy);
    trackList.append(trackRow);
  }

  librarySection.append(trackList);
  grid.append(librarySection);

  const controlsSection = createElement("section", "options-card");
  const controlsHead = createElement("div", "options-card-head");
  controlsHead.append(createElement("h2", undefined, "controls"));
  controlsHead.append(
    createElement(
      "p",
      undefined,
      "adjust global behavior and preview the currently selected sequence."
    )
  );
  controlsSection.append(controlsHead);

  const enabledLabel = createElement("label", "options-toggle");
  enabledLabel.append(createElement("span", undefined, "extension enabled"));
  const enabledInput = createElement("input") as HTMLInputElement;
  enabledInput.dataset.action = "toggle-enabled";
  enabledInput.type = "checkbox";
  enabledInput.checked = settings.enabled;
  enabledLabel.append(enabledInput);
  controlsSection.append(enabledLabel);

  const volumeValue = Math.round(settings.volume * 100);
  const volumeLabel = createElement("label", "options-field");
  const volumeSpan = createElement("span");
  volumeSpan.append("master volume ");
  volumeSpan.append(createElement("strong", undefined, `${volumeValue}%`));
  volumeLabel.append(volumeSpan);
  const volumeInput = createElement("input") as HTMLInputElement;
  volumeInput.dataset.action = "set-volume";
  volumeInput.type = "range";
  volumeInput.min = "0";
  volumeInput.max = "100";
  volumeInput.value = String(volumeValue);
  volumeLabel.append(volumeInput);
  controlsSection.append(volumeLabel);

  const actions = createElement("div", "options-actions");
  const previewButton = createElement("button", undefined, "preview selected track") as HTMLButtonElement;
  previewButton.dataset.action = "preview-track";
  const resetButton = createElement("button", undefined, "reset selected progression") as HTMLButtonElement;
  resetButton.dataset.action = "reset-track";
  actions.append(previewButton, resetButton);
  controlsSection.append(actions);
  grid.append(controlsSection);

  const hostsSection = createElement("section", "options-card");
  const hostsHead = createElement("div", "options-card-head");
  hostsHead.append(createElement("h2", undefined, "muted hosts"));
  hostsHead.append(
    createElement("p", undefined, "manage the sites where typing should stay silent.")
  );
  hostsSection.append(hostsHead);

  const hostForm = createElement("form", "host-form") as HTMLFormElement;
  hostForm.dataset.action = "add-host";
  const hostInput = createElement("input") as HTMLInputElement;
  hostInput.name = "host";
  hostInput.type = "text";
  hostInput.placeholder = "example.com";
  hostInput.autocomplete = "off";
  const addHostButton = createElement("button", undefined, "add host") as HTMLButtonElement;
  addHostButton.type = "submit";
  hostForm.append(hostInput, addHostButton);
  hostsSection.append(hostForm);

  const hostList = createElement("div", "host-list");
  if (settings.mutedHosts.length === 0) {
    hostList.append(createElement("p", "empty-state", "no muted hosts yet"));
  } else {
    for (const host of settings.mutedHosts) {
      const hostRow = createElement("div", "host-row");
      hostRow.append(createElement("span", undefined, host));
      const removeButton = createElement("button", undefined, "remove") as HTMLButtonElement;
      removeButton.dataset.action = "remove-host";
      removeButton.dataset.host = host;
      removeButton.type = "button";
      hostRow.append(removeButton);
      hostList.append(hostRow);
    }
  }

  hostsSection.append(hostList);
  grid.append(hostsSection);

  optionsRootElement.replaceChildren(grid);

  for (const input of Array.from(
    optionsRootElement.querySelectorAll<HTMLInputElement>('input[name="selected-track"]')
  )) {
    input.addEventListener("change", async () => {
      currentSettings = await updatePartialSettings({
        selectedTrackId: input.value
      });
      render(currentSettings);
    });
  }

  enabledInput?.addEventListener("change", async () => {
    currentSettings = await updatePartialSettings({
      enabled: enabledInput.checked
    });
    render(currentSettings);
  });

  volumeInput?.addEventListener("input", async () => {
    currentSettings = await updatePartialSettings({
      volume: Number(volumeInput.value) / 100
    });
    render(currentSettings);
  });

  previewButton?.addEventListener("click", async () => {
    await previewTrack(settings.selectedTrackId);
  });

  resetButton?.addEventListener("click", async () => {
    await resetProgression(settings.selectedTrackId);
  });

  hostForm?.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!currentSettings) {
      return;
    }

    const submittedHostInput = hostForm.elements.namedItem("host");

    if (!(submittedHostInput instanceof HTMLInputElement)) {
      return;
    }

    const host = submittedHostInput.value.trim().toLowerCase();

    if (!host) {
      return;
    }

    currentSettings = await updateSettings({
      ...currentSettings,
      mutedHosts: [...new Set([...currentSettings.mutedHosts, host])]
    });
    hostForm.reset();
    render(currentSettings);
  });

  for (const removeButton of Array.from(
    optionsRootElement.querySelectorAll<HTMLButtonElement>('[data-action="remove-host"]')
  )) {
    removeButton.addEventListener("click", async () => {
      if (!currentSettings) {
        return;
      }

      currentSettings = await updateSettings({
        ...currentSettings,
        mutedHosts: currentSettings.mutedHosts.filter(
          (host) => host !== removeButton.dataset.host
        )
      });
      render(currentSettings);
    });
  }
}

const unsubscribe = subscribeToSettings((settings) => {
  currentSettings = settings;
  render(settings);
});

window.addEventListener("unload", unsubscribe);

void requestSettings().then((settings) => {
  currentSettings = settings;
  render(settings);
});
