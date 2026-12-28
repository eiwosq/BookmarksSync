import { getBrowserApi } from "../shared/browser-api.js";
import {
  MAX_TABS,
  MAX_URL_LENGTH,
  MAX_TITLE_LENGTH,
  PROTOCOL_VERSION,
  validateSnapshot,
  type BrowserSnapshot,
  type TabSnapshot,
  type WindowSnapshot
} from "../shared/protocol.js";

function isReplicableUrl(value: unknown): value is string {
  if (typeof value !== "string" || value.length === 0 || value.length > MAX_URL_LENGTH) {
    return false;
  }
  try {
    const parsed = new URL(value);
    if (!["http:", "https:", "file:"].includes(parsed.protocol)) return false;
    return parsed.username.length === 0 && parsed.password.length === 0;
  } catch {
    return false;
  }
}

function truncateTitle(value: string): string {
  return Array.from(value).slice(0, MAX_TITLE_LENGTH).join("");
}

/**
 * Collect a complete snapshot of normal Chrome windows.
 *
 * Browser-internal pages are intentionally omitted. Empty windows are omitted
 * too, but an entirely empty/unsupported state is rejected by validation so
 * the last valid snapshot in the native host is never overwritten accidentally.
 */
export async function collectSnapshot(
  api: typeof chrome = getBrowserApi()
): Promise<BrowserSnapshot> {
  const browserWindows = await api.windows.getAll({
    populate: true,
    windowTypes: ["normal"]
  });

  const windows: WindowSnapshot[] = [];
  let totalTabs = 0;

  for (const sourceWindow of browserWindows) {
    if (sourceWindow.id === undefined || sourceWindow.id < 0 || sourceWindow.incognito) {
      continue;
    }

    const sourceTabs = [...(sourceWindow.tabs ?? [])]
      .sort((left, right) => (left.index ?? 0) - (right.index ?? 0));

    const tabs: TabSnapshot[] = [];
    for (const sourceTab of sourceTabs) {
      const url = sourceTab.url ?? sourceTab.pendingUrl;
      if (sourceTab.id === undefined || sourceTab.id < 0 || !isReplicableUrl(url)) {
        continue;
      }

      const tab: TabSnapshot = {
        id: String(sourceTab.id),
        url,
        title: truncateTitle(sourceTab.title ?? url),
        index: sourceTab.index ?? tabs.length,
        windowId: sourceWindow.id,
        windowIndex: windows.length,
        pinned: sourceTab.pinned ?? false,
        active: sourceTab.active ?? false
      };

      if (typeof sourceTab.lastAccessed === "number" &&
          Number.isFinite(sourceTab.lastAccessed)) {
        tab.lastAccessed = sourceTab.lastAccessed;
      }

      tabs.push(tab);
      totalTabs += 1;
      if (totalTabs > MAX_TABS) {
        throw new Error("Chrome currently has more than 10,000 replicable tabs; snapshot was not updated.");
      }
    }

    if (tabs.length > 0) {
      windows.push({
        sourceWindowId: sourceWindow.id,
        index: windows.length,
        focused: sourceWindow.focused ?? false,
        tabs
      });
    }
  }

  // If the focused Chrome window contains only excluded internal pages, use
  // the first replicable window as the focus fallback.
  if (windows.length > 0 && !windows.some((window) => window.focused)) {
    windows[0].focused = true;
  }

  return validateSnapshot({
    protocolVersion: PROTOCOL_VERSION,
    source: "chrome",
    generatedAt: new Date().toISOString(),
    windows
  });
}
