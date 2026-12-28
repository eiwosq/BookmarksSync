import { getBrowserApi } from "./browser-api.js";

const api = getBrowserApi();
const role = document.body.dataset.role;
const button = document.querySelector<HTMLButtonElement>("#run");
const status = document.querySelector<HTMLElement>("#status");
const autoSetting = document.querySelector<HTMLElement>("#auto-setting");
const autoCheckbox = document.querySelector<HTMLInputElement>("#auto-sync");

if (!button || !status || !autoSetting || !autoCheckbox) {
  throw new Error("BookmarksSync popup markup is incomplete.");
}

const AUTO_SYNC_KEY = "bookmarkssync.autoSyncOnStartup";
const isSource = role === "source";

if (isSource) {
  autoSetting.hidden = true;
  button.textContent = "Publish Chrome bookmarks now";
  status.textContent = "Chrome is the source of truth. Changes in its Bookmarks Bar are published automatically.";
} else {
  button.textContent = "Synchronize bookmarks now";
  status.textContent = "Only this browser's Bookmarks Bar is replaced. Other bookmark folders and open tabs are untouched.";

  void api.storage.local.get(AUTO_SYNC_KEY).then((values) => {
    autoCheckbox.checked = values[AUTO_SYNC_KEY] === true;
  });
}

autoCheckbox.addEventListener("change", () => {
  if (autoCheckbox.checked && !window.confirm(
    "Enable automatic synchronization at this browser's startup? Each run replaces this browser's Bookmarks Bar contents with Chrome's copy. Other bookmark folders and open tabs are not changed."
  )) {
    autoCheckbox.checked = false;
    return;
  }

  void api.storage.local.set({ [AUTO_SYNC_KEY]: autoCheckbox.checked }).then(() => {
    status.textContent = autoCheckbox.checked
      ? "Automatic synchronization is enabled for the next this browser's startup."
      : "Automatic synchronization is disabled.";
  }).catch((error: unknown) => {
    autoCheckbox.checked = false;
    status.textContent = error instanceof Error ? error.message : String(error);
  });
});

button.addEventListener("click", () => {
  if (!isSource && !window.confirm(
    "Replace the contents of this browser's Bookmarks Bar with the latest Chrome copy? Existing items in this browser's Bookmarks Bar will be replaced. Other bookmark folders and open tabs will not be changed."
  )) {
    return;
  }

  button.disabled = true;
  status.textContent = isSource
    ? "Publishing Chrome's Bookmarks Bar…"
    : "Backing up and replacing this browser's Bookmarks Bar…";

  const messageType = isSource
    ? "bookmarkssync.publish-now"
    : "bookmarkssync.sync-now";

  void api.runtime.sendMessage({ type: messageType }).then(
    (response: {
      ok?: boolean;
      error?: string;
      bookmarksCreated?: number;
      foldersCreated?: number;
    }) => {
      if (!response?.ok) {
        status.textContent = response?.error ?? "BookmarksSync did not complete the operation.";
      } else if (isSource) {
        status.textContent = "Chrome Bookmarks Bar published successfully.";
      } else {
        status.textContent = "Synchronized: " + (response.bookmarksCreated ?? 0) +
          " bookmarks and " + (response.foldersCreated ?? 0) + " folders created.";
      }
    },
    (error: unknown) => {
      status.textContent = error instanceof Error ? error.message : String(error);
    }
  ).finally(() => {
    button.disabled = false;
  });
});
