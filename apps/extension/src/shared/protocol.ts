/** Shared, versioned protocol for Chrome Bookmarks Bar replication. */

export const PROTOCOL_VERSION = 2;
export const MAX_MESSAGE_BYTES = 900 * 1024;
export const MAX_BOOKMARKS = 20_000;
export const MAX_BOOKMARK_DEPTH = 64;
export const MAX_URL_LENGTH = 8_192;
export const MAX_TITLE_LENGTH = 4_096;

export type BookmarkEntry =
  | { type: "bookmark"; title: string; url: string }
  | { type: "folder"; title: string; children: BookmarkEntry[] };

export interface BookmarkSnapshot {
  protocolVersion: typeof PROTOCOL_VERSION;
  source: "chrome";
  generatedAt: string;
  bookmarks: BookmarkEntry[];
}

export type NativeRequest =
  | { protocolVersion: typeof PROTOCOL_VERSION; type: "snapshot.write"; snapshot: BookmarkSnapshot }
  | { protocolVersion: typeof PROTOCOL_VERSION; type: "snapshot.read" };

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

function validText(value: unknown, maxLength: number, allowEmpty = true): value is string {
  if (typeof value !== "string" || value.length > maxLength || (!allowEmpty && value.length === 0)) {
    return false;
  }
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

function validateBookmarkUrl(value: unknown): string {
  if (!validText(value, MAX_URL_LENGTH, false)) {
    throw new SnapshotValidationError("A bookmark has an invalid or oversized URL.");
  }

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new SnapshotValidationError("A bookmark contains a malformed URL.");
  }

  const allowedProtocols = ["http:", "https:", "ftp:", "file:", "mailto:", "tel:"];
  if (!allowedProtocols.includes(parsed.protocol)) {
    throw new SnapshotValidationError("A bookmark uses a blocked URL scheme.");
  }
  if (parsed.username || parsed.password) {
    throw new SnapshotValidationError("Bookmark URLs must not embed credentials.");
  }
  if (["http:", "https:", "ftp:"].includes(parsed.protocol) && !parsed.hostname) {
    throw new SnapshotValidationError("A web bookmark must contain a hostname.");
  }
  return value;
}

/** Validate a complete bookmark-bar tree before it is written or applied. */
export function validateSnapshot(value: unknown): BookmarkSnapshot {
  if (!isRecord(value)) throw new SnapshotValidationError("Snapshot must be an object.");
  if (value.protocolVersion !== PROTOCOL_VERSION || value.source !== "chrome") {
    throw new SnapshotValidationError("Unsupported bookmark snapshot protocol or source.");
  }
  if (typeof value.generatedAt !== "string" ||
      !/(Z|[+-]\d{2}:\d{2})$/.test(value.generatedAt) ||
      !Number.isFinite(Date.parse(value.generatedAt))) {
    throw new SnapshotValidationError("Snapshot timestamp must be timezone-aware ISO 8601.");
  }
  if (!Array.isArray(value.bookmarks)) {
    throw new SnapshotValidationError("Snapshot bookmarks must be an array.");
  }

  let total = 0;
  const visit = (raw: unknown, depth: number): BookmarkEntry => {
    if (!isRecord(raw)) throw new SnapshotValidationError("A bookmark entry is malformed.");
    if (depth > MAX_BOOKMARK_DEPTH) {
      throw new SnapshotValidationError("Bookmark folders are nested too deeply.");
    }
    total += 1;
    if (total > MAX_BOOKMARKS) {
      throw new SnapshotValidationError("Snapshot contains too many bookmarks and folders.");
    }
    if (!validText(raw.title, MAX_TITLE_LENGTH, true)) {
      throw new SnapshotValidationError("A bookmark title is malformed or too long.");
    }

    if (raw.type === "bookmark") {
      return {
        type: "bookmark",
        title: raw.title,
        url: validateBookmarkUrl(raw.url)
      };
    }
    if (raw.type === "folder" && Array.isArray(raw.children)) {
      return {
        type: "folder",
        title: raw.title,
        children: raw.children.map((child) => visit(child, depth + 1))
      };
    }
    throw new SnapshotValidationError("A bookmark entry must be a bookmark or folder.");
  };

  const snapshot: BookmarkSnapshot = {
    protocolVersion: PROTOCOL_VERSION,
    source: "chrome",
    generatedAt: value.generatedAt,
    bookmarks: value.bookmarks.map((entry) => visit(entry, 0))
  };

  if (new TextEncoder().encode(JSON.stringify(snapshot)).byteLength > MAX_MESSAGE_BYTES) {
    throw new SnapshotValidationError("Bookmark snapshot exceeds the Native Messaging 900 KiB limit.");
  }
  return snapshot;
}
