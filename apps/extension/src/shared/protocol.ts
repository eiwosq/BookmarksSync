/** Protocol shared by browser extensions and the Native Messaging host. */

export const PROTOCOL_VERSION = 1;
export const MAX_MESSAGE_BYTES = 900 * 1024;
export const MAX_WINDOWS = 128;
export const MAX_TABS = 10_000;
export const MAX_URL_LENGTH = 8_192;
export const MAX_TITLE_LENGTH = 4_096;

export interface TabSnapshot {
  id: string;
  url: string;
  title: string;
  index: number;
  windowId: number;
  windowIndex: number;
  pinned: boolean;
  active: boolean;
  lastAccessed?: number;
}

export interface WindowSnapshot {
  sourceWindowId: number;
  index: number;
  focused: boolean;
  tabs: TabSnapshot[];
}

export interface BrowserSnapshot {
  protocolVersion: typeof PROTOCOL_VERSION;
  source: "chrome";
  generatedAt: string;
  windows: WindowSnapshot[];
}

export type NativeRequest =
  | {
      protocolVersion: typeof PROTOCOL_VERSION;
      type: "snapshot.write";
      snapshot: BrowserSnapshot;
    }
  | {
      protocolVersion: typeof PROTOCOL_VERSION;
      type: "snapshot.read";
    };

export interface NativeResponse {
  protocolVersion: number;
  ok: boolean;
  snapshot?: unknown;
  generatedAt?: string;
  error?: string;
}

export class SnapshotValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SnapshotValidationError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isBoolean(value: unknown): value is boolean {
  return typeof value === "boolean";
}

function hasValidUnicode(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(index + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return false;
      index += 1;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      return false;
    }
  }
  return true;
}

function validateUrl(value: unknown): string {
  if (typeof value !== "string" || value.length === 0 || value.length > MAX_URL_LENGTH) {
    throw new SnapshotValidationError("A tab has an invalid or oversized URL.");
  }

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new SnapshotValidationError("A tab contains a malformed URL.");
  }

  if (!["http:", "https:", "file:"].includes(parsed.protocol)) {
    throw new SnapshotValidationError("A tab URL uses an unsupported browser-internal scheme.");
  }
  if (parsed.username || parsed.password) {
    throw new SnapshotValidationError("Tab URLs must not contain embedded credentials.");
  }
  return value;
}

/** Validate untrusted data from the local native host before touching browser tabs. */
export function validateSnapshot(value: unknown): BrowserSnapshot {
  if (!isRecord(value)) throw new SnapshotValidationError("Snapshot must be an object.");
  if (value.protocolVersion !== PROTOCOL_VERSION) {
    throw new SnapshotValidationError("Unsupported snapshot protocol version.");
  }
  if (value.source !== "chrome") {
    throw new SnapshotValidationError("Snapshot source must be Chrome.");
  }
  if (typeof value.generatedAt !== "string" ||
      !/(Z|[+-]\d{2}:\d{2})$/.test(value.generatedAt) ||
      !Number.isFinite(Date.parse(value.generatedAt))) {
    throw new SnapshotValidationError("Snapshot timestamp must be a timezone-aware ISO 8601 value.");
  }
  if (!Array.isArray(value.windows) || value.windows.length === 0 ||
      value.windows.length > MAX_WINDOWS) {
    throw new SnapshotValidationError("Snapshot must contain between 1 and 128 windows.");
  }

  const seenWindowIds = new Set<number>();
  const seenTabIds = new Set<string>();
  const windows: WindowSnapshot[] = [];
  let totalTabs = 0;
  let focusedWindows = 0;

  for (let windowIndex = 0; windowIndex < value.windows.length; windowIndex += 1) {
    const rawWindow: unknown = value.windows[windowIndex];
    if (!isRecord(rawWindow)) throw new SnapshotValidationError("A window entry is malformed.");
    const sourceWindowId = rawWindow.sourceWindowId;
    if (!isNonNegativeInteger(sourceWindowId) || seenWindowIds.has(sourceWindowId)) {
      throw new SnapshotValidationError("Window IDs must be unique non-negative integers.");
    }
    seenWindowIds.add(sourceWindowId);

    if (rawWindow.index !== windowIndex || !isBoolean(rawWindow.focused) ||
        !Array.isArray(rawWindow.tabs)) {
      throw new SnapshotValidationError("Window indexes and fields are invalid.");
    }
    if (rawWindow.focused) focusedWindows += 1;

    const tabs: TabSnapshot[] = [];
    let previousTabIndex = -1;
    let activeTabs = 0;
    let encounteredUnpinnedTab = false;

    for (const rawTab of rawWindow.tabs) {
      if (!isRecord(rawTab)) throw new SnapshotValidationError("A tab entry is malformed.");
      if (typeof rawTab.id !== "string" || rawTab.id.length === 0 ||
          rawTab.id.length > 128 || !hasValidUnicode(rawTab.id) ||
          seenTabIds.has(rawTab.id)) {
        throw new SnapshotValidationError("Tab IDs must be valid, non-empty, and unique.");
      }
      seenTabIds.add(rawTab.id);

      if (!isNonNegativeInteger(rawTab.index) || rawTab.index <= previousTabIndex ||
          rawTab.windowId !== sourceWindowId || rawTab.windowIndex !== windowIndex) {
        throw new SnapshotValidationError("Tab order or window references are inconsistent.");
      }
      previousTabIndex = rawTab.index;

      if (typeof rawTab.title !== "string" || rawTab.title.length > MAX_TITLE_LENGTH ||
          !hasValidUnicode(rawTab.title)) {
        throw new SnapshotValidationError("A tab title is malformed or too long.");
      }
      if (!isBoolean(rawTab.pinned) || !isBoolean(rawTab.active)) {
        throw new SnapshotValidationError("Tab pinned/active flags must be booleans.");
      }
      if (rawTab.pinned && encounteredUnpinnedTab) {
        throw new SnapshotValidationError("Pinned tabs must precede unpinned tabs in a window.");
      }
      if (!rawTab.pinned) encounteredUnpinnedTab = true;

      const tab: TabSnapshot = {
        id: rawTab.id,
        url: validateUrl(rawTab.url),
        title: rawTab.title,
        index: rawTab.index,
        windowId: sourceWindowId,
        windowIndex,
        pinned: rawTab.pinned,
        active: rawTab.active
      };

      if (rawTab.lastAccessed !== undefined) {
        if (typeof rawTab.lastAccessed !== "number" || !Number.isFinite(rawTab.lastAccessed)) {
          throw new SnapshotValidationError("Tab lastAccessed must be a finite number.");
        }
        tab.lastAccessed = rawTab.lastAccessed;
      }

      if (tab.active) activeTabs += 1;
      tabs.push(tab);
      totalTabs += 1;
      if (totalTabs > MAX_TABS) {
        throw new SnapshotValidationError("Snapshot contains more than 10,000 tabs.");
      }
    }

    if (activeTabs > 1) {
      throw new SnapshotValidationError("A window cannot contain multiple active tabs.");
    }

    windows.push({
      sourceWindowId,
      index: windowIndex,
      focused: rawWindow.focused,
      tabs
    });
  }

  if (totalTabs === 0) {
    throw new SnapshotValidationError("Snapshot contains no replicable tabs.");
  }
  if (focusedWindows > 1) {
    throw new SnapshotValidationError("Only one source window may be focused.");
  }

  const snapshot: BrowserSnapshot = {
    protocolVersion: PROTOCOL_VERSION,
    source: "chrome",
    generatedAt: value.generatedAt,
    windows
  };
  const size = new TextEncoder().encode(JSON.stringify(snapshot)).byteLength;
  if (size > MAX_MESSAGE_BYTES) {
    throw new SnapshotValidationError("Snapshot exceeds the Native Messaging 900 KiB limit.");
  }
  return snapshot;
}
