import { getBrowserApi } from "../shared/browser-api.js";
import {
  PROTOCOL_VERSION,
  validateSnapshot,
  type BookmarkEntry,
  type BookmarkSnapshot
} from "../shared/protocol.js";

type BookmarkNodeWithFolderType = chrome.bookmarks.BookmarkTreeNode & {
  folderType?: string;
};

/** Find Chrome's built-in Bookmarks Bar without relying on its localized title. */
export function findBookmarksBar(
  roots: chrome.bookmarks.BookmarkTreeNode[]
): chrome.bookmarks.BookmarkTreeNode {
  const children = roots[0]?.children ?? [];
  const toolbar = children.find(
    (node) => (node as BookmarkNodeWithFolderType).folderType === "bookmarks-bar"
  ) ?? children.find((node) => node.id === "1") ?? children[0];

  if (!toolbar || toolbar.url !== undefined) {
    throw new Error("Could not identify Chrome's built-in Bookmarks Bar folder.");
  }
  return toolbar;
}

function collectEntry(node: chrome.bookmarks.BookmarkTreeNode, depth: number): BookmarkEntry {
  if (depth > 64) throw new Error("The Chrome bookmark tree is nested too deeply.");
  if (typeof node.url === "string") {
    return { type: "bookmark", title: node.title ?? "", url: node.url };
  }
  return {
    type: "folder",
    title: node.title ?? "",
    children: (node.children ?? []).map((child) => collectEntry(child, depth + 1))
  };
}

/** Capture only the Chrome Bookmarks Bar, including its nested folders. */
export async function collectSnapshot(
  api: typeof chrome = getBrowserApi()
): Promise<BookmarkSnapshot> {
  const roots = await api.bookmarks.getTree();
  const toolbar = findBookmarksBar(roots);
  const snapshot = {
    protocolVersion: PROTOCOL_VERSION,
    source: "chrome",
    generatedAt: new Date().toISOString(),
    bookmarks: (toolbar.children ?? []).map((node) => collectEntry(node, 0))
  };
  return validateSnapshot(snapshot);
}
