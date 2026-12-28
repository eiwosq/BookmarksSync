import { getBrowserApi } from "../shared/browser-api.js";
import { validateSnapshot, type BookmarkEntry, type BookmarkSnapshot } from "../shared/protocol.js";

const BACKUP_KEY = "bookmarkssync.pendingBookmarksBarBackup";
type BookmarkApiNode = chrome.bookmarks.BookmarkTreeNode & { folderType?: string; unmodifiable?: string };

interface PendingBackup {
  createdAt: string;
  children: BookmarkEntry[];
}

interface ToolbarState {
  id: string;
  children: BookmarkEntry[];
  rawChildren: chrome.bookmarks.BookmarkTreeNode[];
}

export interface BookmarkSyncResult {
  bookmarksCreated: number;
  foldersCreated: number;
  bookmarksRemoved: number;
  foldersRemoved: number;
}

function findBookmarksBar(roots: chrome.bookmarks.BookmarkTreeNode[]): chrome.bookmarks.BookmarkTreeNode {
  const children = roots[0]?.children ?? [];
  const toolbar = children.find(
    (node) => (node as BookmarkApiNode).folderType === "bookmarks-bar"
  ) ?? children.find((node) => node.id === "toolbar_____")
    ?? children.find((node) => node.id === "1")
    ?? children[0];

  if (!toolbar || toolbar.url !== undefined) {
    throw new Error("Could not identify this browser's built-in Bookmarks Bar.");
  }
  return toolbar;
}

function toEntry(node: chrome.bookmarks.BookmarkTreeNode, depth = 0): BookmarkEntry {
  if (depth > 64) throw new Error("The destination bookmark tree is nested too deeply.");
  if (typeof node.url === "string") return { type: "bookmark", title: node.title ?? "", url: node.url };
  return {
    type: "folder",
    title: node.title ?? "",
    children: (node.children ?? []).map((child) => toEntry(child, depth + 1))
  };
}

function countEntries(entries: BookmarkEntry[]): { bookmarks: number; folders: number } {
  let bookmarks = 0;
  let folders = 0;
  const visit = (entry: BookmarkEntry): void => {
    if (entry.type === "bookmark") bookmarks += 1;
    else {
      folders += 1;
      entry.children.forEach(visit);
    }
  };
  entries.forEach(visit);
  return { bookmarks, folders };
}

function assertRemovable(nodes: chrome.bookmarks.BookmarkTreeNode[]): void {
  const visit = (node: chrome.bookmarks.BookmarkTreeNode): void => {
    if ((node as BookmarkApiNode).unmodifiable === "managed") {
      throw new Error("The destination Bookmarks Bar contains a managed, read-only item.");
    }
    (node.children ?? []).forEach(visit);
  };
  nodes.forEach(visit);
}

async function clearChildren(api: typeof chrome, parentId: string): Promise<void> {
  const children = await api.bookmarks.getChildren(parentId);
  assertRemovable(children);
  for (const child of [...children].reverse()) await api.bookmarks.removeTree(child.id);
}

async function createEntries(api: typeof chrome, parentId: string, entries: BookmarkEntry[]): Promise<void> {
  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index];
    if (entry.type === "bookmark") {
      await api.bookmarks.create({ parentId, index, title: entry.title, url: entry.url });
    } else {
      const folder = await api.bookmarks.create({ parentId, index, title: entry.title });
      await createEntries(api, folder.id, entry.children);
    }
  }
}

async function readToolbar(api: typeof chrome): Promise<ToolbarState> {
  const roots = await api.bookmarks.getTree();
  const toolbar = findBookmarksBar(roots);
  const rawChildren = toolbar.children ?? [];
  return {
    id: toolbar.id,
    rawChildren,
    children: rawChildren.map((node) => toEntry(node))
  };
}

async function readBackup(api: typeof chrome): Promise<PendingBackup | undefined> {
  const values = await api.storage.local.get(BACKUP_KEY);
  const raw = values[BACKUP_KEY];
  if (!raw || typeof raw !== "object") return undefined;
  const backup = raw as Partial<PendingBackup>;
  if (!Array.isArray(backup.children)) {
    throw new Error("An interrupted synchronization backup is malformed; it was retained.");
  }
  const createdAt = typeof backup.createdAt === "string" ? backup.createdAt : new Date().toISOString();
  const normalized = validateSnapshot({
    protocolVersion: 2, source: "chrome", generatedAt: createdAt, bookmarks: backup.children
  });
  return { createdAt, children: normalized.bookmarks };
}

/** Restore the destination toolbar after a browser or extension interruption. */
export async function recoverInterruptedSync(api: typeof chrome = getBrowserApi()): Promise<void> {
  const backup = await readBackup(api);
  if (!backup) return;
  const toolbar = await readToolbar(api);
  assertRemovable(toolbar.rawChildren);
  await clearChildren(api, toolbar.id);
  await createEntries(api, toolbar.id, backup.children);
  await api.storage.local.remove(BACKUP_KEY);
}

/**
 * Replace only the destination Bookmarks Bar. Other bookmark roots, open tabs,
 * windows, history, and browser sessions are never queried or modified.
 * A complete backup is stored before the first mutation.
 */
export async function replaceWithSnapshot(
  untrustedSnapshot: unknown,
  api: typeof chrome = getBrowserApi()
): Promise<BookmarkSyncResult> {
  const snapshot: BookmarkSnapshot = validateSnapshot(untrustedSnapshot);
  await recoverInterruptedSync(api);

  const current = await readToolbar(api);
  const oldCounts = countEntries(current.children);
  assertRemovable(current.rawChildren);

  const backup: PendingBackup = { createdAt: new Date().toISOString(), children: current.children };
  await api.storage.local.set({ [BACKUP_KEY]: backup });

  try {
    await clearChildren(api, current.id);
    await createEntries(api, current.id, snapshot.bookmarks);
    const verified = await readToolbar(api);
    if (JSON.stringify(verified.children) !== JSON.stringify(snapshot.bookmarks)) {
      throw new Error("The destination Bookmarks Bar did not match the source after writing.");
    }
    await api.storage.local.remove(BACKUP_KEY);
  } catch (error) {
    try {
      const latest = await readToolbar(api);
      assertRemovable(latest.rawChildren);
      await clearChildren(api, latest.id);
      await createEntries(api, latest.id, backup.children);
      await api.storage.local.remove(BACKUP_KEY);
    } catch (rollbackError) {
      throw new Error(
        "Bookmark synchronization failed and automatic rollback could not finish. " +
        "The recovery backup remains in extension storage. Original error: " +
        String(error) + ". Rollback error: " + String(rollbackError)
      );
    }
    throw new Error(
      "Bookmark synchronization failed; the previous Bookmarks Bar was restored. " +
      (error instanceof Error ? error.message : String(error))
    );
  }

  const newCounts = countEntries(snapshot.bookmarks);
  return {
    bookmarksCreated: newCounts.bookmarks,
    foldersCreated: newCounts.folders,
    bookmarksRemoved: oldCounts.bookmarks,
    foldersRemoved: oldCounts.folders
  };
}
