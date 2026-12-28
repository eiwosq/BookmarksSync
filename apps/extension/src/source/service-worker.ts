import { getBrowserApi } from "../shared/browser-api.js";
import { collectSnapshot } from "./collect-snapshot.js";
import { writeSnapshot } from "../shared/native-messaging.js";

const api = getBrowserApi();
const UPDATE_DEBOUNCE_MS = 180;

let updateTimer: ReturnType<typeof setTimeout> | undefined;
let snapshotDirty = false;
let publishing: Promise<void> | undefined;

function scheduleSnapshotUpdate(): void {
  snapshotDirty = true;
  if (updateTimer !== undefined) clearTimeout(updateTimer);
  updateTimer = setTimeout(() => {
    updateTimer = undefined;
    void publishLatestSnapshot().catch((error: unknown) => {
      console.error("BookmarksSync could not publish the Chrome snapshot:", error);
    });
  }, UPDATE_DEBOUNCE_MS);
}

async function publishLatestSnapshot(): Promise<void> {
  snapshotDirty = true;
  if (updateTimer !== undefined) {
    clearTimeout(updateTimer);
    updateTimer = undefined;
  }

  if (publishing) return publishing;

  publishing = (async () => {
    while (snapshotDirty) {
      snapshotDirty = false;
      const snapshot = await collectSnapshot(api);
      await writeSnapshot(snapshot);
      const tabCount = snapshot.windows.reduce((sum, window) => sum + window.tabs.length, 0);
      console.info(
        "BookmarksSync published " + snapshot.windows.length +
        " Chrome window(s) and " + tabCount + " tab(s)."
      );
    }
  })();

  try {
    await publishing;
  } finally {
    publishing = undefined;
    if (snapshotDirty) scheduleSnapshotUpdate();
  }
}

api.runtime.onInstalled.addListener(() => {
  void publishLatestSnapshot().catch((error: unknown) => {
    console.error("BookmarksSync initial Chrome snapshot failed:", error);
  });
});

api.runtime.onStartup.addListener(() => {
  void publishLatestSnapshot().catch((error: unknown) => {
    console.error("BookmarksSync startup snapshot failed:", error);
  });
});

api.tabs.onCreated.addListener(scheduleSnapshotUpdate);
api.tabs.onRemoved.addListener(scheduleSnapshotUpdate);
api.tabs.onMoved.addListener(scheduleSnapshotUpdate);
api.tabs.onAttached.addListener(scheduleSnapshotUpdate);
api.tabs.onDetached.addListener(scheduleSnapshotUpdate);
api.tabs.onReplaced.addListener(scheduleSnapshotUpdate);
api.tabs.onActivated.addListener(scheduleSnapshotUpdate);
api.tabs.onUpdated.addListener((_tabId, changeInfo) => {
  if (changeInfo.url !== undefined ||
      changeInfo.title !== undefined ||
      changeInfo.pinned !== undefined) {
    scheduleSnapshotUpdate();
  }
});

api.windows.onCreated.addListener(scheduleSnapshotUpdate);
api.windows.onRemoved.addListener(scheduleSnapshotUpdate);
api.windows.onFocusChanged.addListener(scheduleSnapshotUpdate);

// Capture immediately when the background context is first evaluated, including
// after extension reload/update. Tab/window events keep the snapshot current later.
scheduleSnapshotUpdate();

api.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== "bookmarkssync.publish-now") return;

  void publishLatestSnapshot().then(
    () => sendResponse({ ok: true }),
    (error: unknown) => sendResponse({
      ok: false,
      error: error instanceof Error ? error.message : String(error)
    })
  );
  return true;
});
