import { collectSnapshot } from "./collect-snapshot.js";
import { writeSnapshot } from "../shared/native-messaging.js";

let updateQueue: Promise<void> = Promise.resolve();

function scheduleSnapshotUpdate(): void {
  updateQueue = updateQueue
    .then(async () => {
      const snapshot = await collectSnapshot();
      await writeSnapshot(snapshot);
    })
    .catch((error: unknown) => {
      console.error("Failed to update the authoritative tab snapshot:", error);
    });
}

chrome.runtime.onInstalled.addListener(scheduleSnapshotUpdate);
chrome.runtime.onStartup.addListener(scheduleSnapshotUpdate);
chrome.tabs.onCreated.addListener(scheduleSnapshotUpdate);
chrome.tabs.onRemoved.addListener(scheduleSnapshotUpdate);
chrome.tabs.onMoved.addListener(scheduleSnapshotUpdate);
chrome.tabs.onAttached.addListener(scheduleSnapshotUpdate);
chrome.tabs.onDetached.addListener(scheduleSnapshotUpdate);
chrome.tabs.onUpdated.addListener((_tabId, changeInfo) => {
  if (changeInfo.url || changeInfo.title || changeInfo.pinned) {
    scheduleSnapshotUpdate();
  }
});
chrome.tabs.onActivated.addListener(scheduleSnapshotUpdate);
chrome.windows.onCreated.addListener(scheduleSnapshotUpdate);
chrome.windows.onRemoved.addListener(scheduleSnapshotUpdate);
chrome.windows.onFocusChanged.addListener(scheduleSnapshotUpdate);

// Capture the state when the service worker is started.
scheduleSnapshotUpdate();
