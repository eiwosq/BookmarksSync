import { getBrowserApi } from "../shared/browser-api.js";
import { readSnapshot, type DestinationBrowser } from "../shared/native-messaging.js";
import { replaceWithSnapshot } from "./reconcile.js";

const api = getBrowserApi();
const DESTINATION_BROWSER: DestinationBrowser =
  globalThis.location?.protocol === "moz-extension:" ? "firefox" : "chromium";

const STARTUP_GRACE_MS = 1_500;
const STARTUP_SAMPLE_MS = 300;
const STARTUP_QUIET_MS = 900;
const STARTUP_MAX_WAIT_MS = 12_000;

let synchronization: Promise<void> | undefined;

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function getStartupSignature(): Promise<string> {
  const windows = await api.windows.getAll({
    populate: true,
    windowTypes: ["normal"]
  });
  return JSON.stringify(
    windows
      .filter((window) => !window.incognito)
      .map((window) => ({
        id: window.id,
        tabs: (window.tabs ?? []).map((tab) => ({
          id: tab.id,
          url: tab.pendingUrl ?? tab.url ?? "",
          status: tab.status ?? ""
        }))
      }))
  );
}

/**
 * Wait for session restoration to quiet down. Chromium/Firefox do not expose a
 * cross-browser "session restore finished" event, so this uses a bounded grace
 * period plus stable window/tab IDs and URLs.
 */
async function waitForStartupRestore(): Promise<void> {
  await delay(STARTUP_GRACE_MS);
  const deadline = Date.now() + STARTUP_MAX_WAIT_MS;
  let previousSignature = "";
  let stableSince = Date.now();

  while (Date.now() < deadline) {
    const signature = await getStartupSignature();
    if (signature !== previousSignature) {
      previousSignature = signature;
      stableSince = Date.now();
    } else if (Date.now() - stableSince >= STARTUP_QUIET_MS) {
      return;
    }
    await delay(STARTUP_SAMPLE_MS);
  }
}

async function performSynchronization(waitForRestore: boolean): Promise<void> {
  if (waitForRestore) await waitForStartupRestore();

  // The entire snapshot is received and validated before reconcile can change
  // any browser window. A missing/corrupt snapshot therefore leaves tabs alone.
  const snapshot = await readSnapshot(DESTINATION_BROWSER);
  const result = await replaceWithSnapshot(snapshot, api);
  console.info(
    "BookmarksSync synchronized " + result.tabsCreated + " tab(s) in " +
    result.windowsCreated + " window(s)."
  );
}

function synchronize(waitForRestore: boolean): Promise<void> {
  if (synchronization) return synchronization;

  synchronization = performSynchronization(waitForRestore).finally(() => {
    synchronization = undefined;
  });
  return synchronization;
}

api.runtime.onStartup.addListener(() => {
  void synchronize(true).catch((error: unknown) => {
    console.error("BookmarksSync startup synchronization failed:", error);
  });
});

api.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== "bookmarkssync.sync-now") return;

  void synchronize(false).then(
    () => sendResponse({ ok: true }),
    (error: unknown) => sendResponse({
      ok: false,
      error: error instanceof Error ? error.message : String(error)
    })
  );
  return true;
});
