import { PROTOCOL_VERSION, type BrowserSnapshot } from "../shared/protocol.js";

/**
 * Collects the full Chrome window/tab layout.
 * Stable cross-browser identities are not needed for the initial snapshot
 * replacement workflow; destination tabs will be recreated from their URLs.
 */
export async function collectSnapshot(): Promise<BrowserSnapshot> {
  const windows = await chrome.windows.getAll({ populate: true });

  const orderedWindows = [...windows].sort((a, b) => (a.id ?? 0) - (b.id ?? 0));

  return {
    protocolVersion: PROTOCOL_VERSION,
    source: "chrome",
    generatedAt: new Date().toISOString(),
    windows: orderedWindows.map((window, windowIndex) => ({
      sourceWindowId: window.id ?? -1,
      index: windowIndex,
      focused: window.focused ?? false,
      tabs: [...(window.tabs ?? [])]
        .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
        .filter((tab) => typeof tab.url === "string" && isReplicableUrl(tab.url))
        .map((tab) => ({
          id: String(tab.id ?? ""),
          url: tab.url!,
          title: tab.title ?? tab.url!,
          index: tab.index ?? 0,
          windowId: window.id ?? -1,
          windowIndex,
          pinned: tab.pinned ?? false,
          active: tab.active ?? false,
          lastAccessed: tab.lastAccessed
        }))
    }))
  };
}

function isReplicableUrl(url: string): boolean {
  return url.startsWith("http://") ||
    url.startsWith("https://") ||
    url.startsWith("file://");
}
