import { getBrowserApi } from "../shared/browser-api.js";
import { writeSnapshot } from "../shared/native-messaging.js";
import { collectSnapshot } from "./collect-snapshot.js";

const api = getBrowserApi();
const UPDATE_DEBOUNCE_MS = 350;

let updateTimer: ReturnType<typeof setTimeout> | undefined;
let publishing: Promise<void> | undefined;
let dirty = false;

async function publishLatestSnapshot(): Promise<void> {
  dirty = true;
  if (publishing) return publishing;

  publishing = (async () => {
    while (dirty) {
      dirty = false;
      const snapshot = await collectSnapshot(api);
      await writeSnapshot(snapshot);
    }
  })();

  try {
    await publishing;
  } finally {
    publishing = undefined;
    if (dirty) void publishLatestSnapshot().catch(logPublishError);
  }
}

function logPublishError(error: unknown): void {
  console.error("BookmarksSync could not publish the Chrome Bookmarks Bar:", error);
}

function schedulePublish(): void {
  if (updateTimer !== undefined) clearTimeout(updateTimer);
  updateTimer = setTimeout(() => {
    updateTimer = undefined;
    void publishLatestSnapshot().catch(logPublishError);
  }, UPDATE_DEBOUNCE_MS);
}

api.bookmarks.onCreated.addListener(schedulePublish);
api.bookmarks.onRemoved.addListener(schedulePublish);
api.bookmarks.onChanged.addListener(schedulePublish);
api.bookmarks.onMoved.addListener(schedulePublish);
api.bookmarks.onChildrenReordered.addListener(schedulePublish);
api.bookmarks.onImportEnded.addListener(schedulePublish);

api.runtime.onInstalled.addListener(schedulePublish);
api.runtime.onStartup.addListener(schedulePublish);

api.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
  if (typeof message !== "object" || message === null ||
      (message as { type?: string }).type !== "bookmarkssync.publish-now") {
    return false;
  }

  void publishLatestSnapshot().then(
    () => sendResponse({ ok: true }),
    (error: unknown) => sendResponse({
      ok: false,
      error: error instanceof Error ? error.message : String(error)
    })
  );
  return true;
});

schedulePublish();
