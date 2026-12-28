import { getBrowserApi } from "../shared/browser-api.js";
import { readSnapshot } from "../shared/native-messaging.js";
import { recoverInterruptedSync, replaceWithSnapshot } from "./reconcile.js";

const api = getBrowserApi();
const AUTO_SYNC_KEY = "bookmarkssync.autoSyncOnStartup";
const destinationBrowser = api.runtime.getURL("").startsWith("moz-extension:")
  ? "firefox"
  : "chromium";

async function synchronize(): Promise<{
  ok: true;
  bookmarksCreated: number;
  foldersCreated: number;
  bookmarksRemoved: number;
  foldersRemoved: number;
}> {
  await recoverInterruptedSync(api);
  const snapshot = await readSnapshot(destinationBrowser);
  const result = await replaceWithSnapshot(snapshot, api);
  return { ok: true, ...result };
}

async function recover(): Promise<void> {
  try {
    await recoverInterruptedSync(api);
  } catch (error) {
    console.error("BookmarksSync could not recover an interrupted bookmark sync:", error);
  }
}

api.runtime.onInstalled.addListener(() => { void recover(); });

api.runtime.onStartup.addListener(() => {
  void (async () => {
    await recoverInterruptedSync(api);
    const settings = await api.storage.local.get(AUTO_SYNC_KEY);
    if (settings[AUTO_SYNC_KEY] === true) {
      await synchronize();
    }
  })().catch((error: unknown) => {
    console.error("BookmarksSync automatic startup sync failed:", error);
  });
});

api.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
  if (typeof message !== "object" || message === null ||
      (message as { type?: string }).type !== "bookmarkssync.sync-now") {
    return false;
  }

  void synchronize().then(
    (result) => sendResponse(result),
    (error: unknown) => sendResponse({
      ok: false,
      error: error instanceof Error ? error.message : String(error)
    })
  );
  return true;
});
