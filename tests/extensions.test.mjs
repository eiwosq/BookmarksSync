import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const sampleSnapshot = () => ({
  protocolVersion: 2,
  source: "chrome",
  generatedAt: new Date().toISOString(),
  bookmarks: [
    {
      type: "folder",
      title: "Development",
      children: [
        { type: "bookmark", title: "Example", url: "https://example.com/" },
        {
          type: "folder",
          title: "References",
          children: [
            { type: "bookmark", title: "OpenAI", url: "https://openai.com/" }
          ]
        }
      ]
    },
    { type: "bookmark", title: "Mail", url: "mailto:user@example.com" }
  ]
});

function createBookmarkApi(initialRoots, options = {}) {
  let roots = structuredClone(initialRoots);
  let nextId = 100;
  const storageData = {};

  function findNode(node, id) {
    if (node.id === id) return node;
    for (const child of node.children ?? []) {
      const found = findNode(child, id);
      if (found) return found;
    }
    return undefined;
  }

  function findParent(node, id) {
    for (let index = 0; index < (node.children ?? []).length; index += 1) {
      if (node.children[index].id === id) return { parent: node, index };
      const found = findParent(node.children[index], id);
      if (found) return found;
    }
    return undefined;
  }

  const bookmarks = {
    getTree: async () => structuredClone(roots),
    getChildren: async (id) => {
      const node = findNode(roots[0], id);
      if (!node) throw new Error("missing parent");
      return structuredClone(node.children ?? []);
    },
    removeTree: async (id) => {
      const found = findParent(roots[0], id);
      if (!found) throw new Error("missing bookmark");
      found.parent.children.splice(found.index, 1);
    },
    create: async (details) => {
      if (options.failCreateTitle === details.title && !options.failureUsed) {
        options.failureUsed = true;
        throw new Error("simulated create failure");
      }
      const parent = findNode(roots[0], details.parentId);
      if (!parent) throw new Error("missing parent");
      const node = details.url === undefined
        ? { id: String(nextId++), title: details.title, children: [] }
        : { id: String(nextId++), title: details.title, url: details.url };
      const index = details.index ?? parent.children.length;
      parent.children.splice(index, 0, node);
      return structuredClone(node);
    }
  };

  return {
    api: {
      bookmarks,
      storage: {
        local: {
          get: async (key) => ({ [key]: storageData[key] }),
          set: async (values) => Object.assign(storageData, values),
          remove: async (key) => { delete storageData[key]; }
        }
      }
    },
    getRoots: () => structuredClone(roots)
  };
}

function initialRoots() {
  return [{
    id: "0",
    title: "",
    children: [
      {
        id: "1",
        title: "Bookmarks bar",
        folderType: "bookmarks-bar",
        children: [
          { id: "10", title: "Old item", url: "https://old.example/" },
          {
            id: "11",
            title: "Old folder",
            children: [{ id: "12", title: "Nested old", url: "https://nested-old.example/" }]
          }
        ]
      },
      {
        id: "2",
        title: "Other bookmarks",
        folderType: "other",
        children: [{ id: "20", title: "Keep outside toolbar", url: "https://keep.example/" }]
      }
    ]
  }];
}

function withoutIds(entries) {
  return entries.map((entry) => entry.url === undefined
    ? { type: "folder", title: entry.title, children: withoutIds(entry.children ?? []) }
    : { type: "bookmark", title: entry.title, url: entry.url });
}

test("build emits bookmark-only permissions for Chrome and Edge", async () => {
  const root = "../apps/extension/dist/";
  const source = JSON.parse(await readFile(
    new URL(root + "chrome-source/manifest.json", import.meta.url), "utf8"
  ));
  const destination = JSON.parse(await readFile(
    new URL(root + "chromium-destination/manifest.json", import.meta.url), "utf8"
  ));
  const firefox = JSON.parse(await readFile(
    new URL(root + "firefox-destination/manifest.json", import.meta.url), "utf8"
  ));

  for (const manifest of [source, destination, firefox]) {
    assert.ok(manifest.permissions.includes("bookmarks"));
    assert.ok(manifest.permissions.includes("nativeMessaging"));
    assert.ok(!manifest.permissions.includes("tabs"));
  }
  assert.ok(destination.permissions.includes("storage"));
  assert.equal(destination.background.service_worker, "destination/service-worker.js");

  assert.equal(firefox.browser_specific_settings.gecko.strict_min_version, "128.0");
  assert.deepEqual(
    firefox.browser_specific_settings.gecko.data_collection_permissions,
    { required: ["none"] }
  );
  assert.equal(firefox.name, "BookmarksSync — Bookmark Destination");
  assert.ok(!firefox.name.includes("Firefox"));
  assert.ok(!firefox.name.includes("Mozilla"));
});

test("Chrome collector captures only the Bookmarks Bar and retains nested folders and order", async () => {
  globalThis.chrome = {
    bookmarks: {
      getTree: async () => [{
        id: "0",
        children: [
          {
            id: "1",
            title: "Bookmarks bar",
            folderType: "bookmarks-bar",
            children: [
              { id: "10", title: "Docs", url: "https://docs.example/" },
              {
                id: "11",
                title: "Development",
                children: [
                  { id: "12", title: "OpenAI", url: "https://openai.com/" }
                ]
              }
            ]
          },
          {
            id: "2",
            title: "Other bookmarks",
            folderType: "other",
            children: [{ id: "20", title: "Must not copy", url: "https://other.example/" }]
          }
        ]
      }]
    }
  };

  const { collectSnapshot } = await import("../apps/extension/dist/chrome-source/source/collect-snapshot.js");
  const snapshot = await collectSnapshot(globalThis.chrome);

  assert.equal(snapshot.bookmarks.length, 2);
  assert.equal(snapshot.bookmarks[0].title, "Docs");
  assert.equal(snapshot.bookmarks[1].type, "folder");
  assert.equal(snapshot.bookmarks[1].children[0].title, "OpenAI");
  assert.equal(JSON.stringify(snapshot).includes("Must not copy"), false);
});

test("an actually empty Chrome Bookmarks Bar can be published as an empty tree", async () => {
  globalThis.chrome = {
    bookmarks: {
      getTree: async () => [{
        id: "0",
        children: [{
          id: "1",
          title: "Bookmarks bar",
          folderType: "bookmarks-bar",
          children: []
        }]
      }]
    }
  };

  const { collectSnapshot } = await import("../apps/extension/dist/chrome-source/source/collect-snapshot.js");
  const snapshot = await collectSnapshot(globalThis.chrome);
  assert.deepEqual(snapshot.bookmarks, []);
});

test("destination replaces only its Bookmarks Bar and preserves Other Bookmarks", async () => {
  const fixture = createBookmarkApi(initialRoots());
  const { replaceWithSnapshot } = await import("../apps/extension/dist/chromium-destination/destination/reconcile.js");
  const result = await replaceWithSnapshot(sampleSnapshot(), fixture.api);
  const roots = fixture.getRoots();
  const toolbar = roots[0].children[0];
  const other = roots[0].children[1];

  assert.deepEqual(result, {
    bookmarksCreated: 3,
    foldersCreated: 2,
    bookmarksRemoved: 2,
    foldersRemoved: 1
  });
  assert.deepEqual(withoutIds(toolbar.children), sampleSnapshot().bookmarks);
  assert.deepEqual(other.children, [
    { id: "20", title: "Keep outside toolbar", url: "https://keep.example/" }
  ]);
});

test("destination rolls back the previous Bookmarks Bar when applying a bookmark fails", async () => {
  const fixture = createBookmarkApi(initialRoots(), { failCreateTitle: "OpenAI" });
  const { replaceWithSnapshot } = await import("../apps/extension/dist/chromium-destination/destination/reconcile.js");

  await assert.rejects(
    () => replaceWithSnapshot(sampleSnapshot(), fixture.api),
    /previous Bookmarks Bar was restored/
  );

  const roots = fixture.getRoots();
  assert.deepEqual(withoutIds(roots[0].children[0].children), [
    { type: "bookmark", title: "Old item", url: "https://old.example/" },
    {
      type: "folder",
      title: "Old folder",
      children: [{ type: "bookmark", title: "Nested old", url: "https://nested-old.example/" }]
    }
  ]);
});
