import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const sampleSnapshot = () => ({
  protocolVersion: 1,
  source: "chrome",
  generatedAt: new Date().toISOString(),
  windows: [
    {
      sourceWindowId: 10,
      index: 0,
      focused: true,
      tabs: [
        {
          id: "101",
          url: "https://example.com/",
          title: "Example",
          index: 0,
          windowId: 10,
          windowIndex: 0,
          pinned: true,
          active: false
        },
        {
          id: "102",
          url: "https://openai.com/",
          title: "OpenAI",
          index: 1,
          windowId: 10,
          windowIndex: 0,
          pinned: false,
          active: true
        }
      ]
    }
  ]
});

test("the build emits the correct browser-specific background manifests", async () => {
  const root = "../apps/extension/dist/";
  const chromeManifest = JSON.parse(await readFile(
    new URL(root + "chrome-source/manifest.json", import.meta.url), "utf8"
  ));
  const firefoxManifest = JSON.parse(await readFile(
    new URL(root + "firefox-destination/manifest.json", import.meta.url), "utf8"
  ));
  const chromiumManifest = JSON.parse(await readFile(
    new URL(root + "chromium-destination/manifest.json", import.meta.url), "utf8"
  ));

  assert.equal(chromeManifest.manifest_version, 3);
  assert.equal(typeof chromeManifest.background.service_worker, "string");
  assert.equal(firefoxManifest.manifest_version, 3);
  assert.ok(Array.isArray(firefoxManifest.background.scripts));
  assert.equal(firefoxManifest.background.service_worker, undefined);
  assert.equal(chromiumManifest.manifest_version, 3);
  assert.equal(typeof chromiumManifest.background.service_worker, "string");

  for (const manifest of [chromeManifest, firefoxManifest, chromiumManifest]) {
    assert.ok(manifest.permissions.includes("tabs"));
    assert.ok(manifest.permissions.includes("nativeMessaging"));
  }
});

test("Chrome collector omits browser-internal, private, and empty windows", async () => {
  globalThis.chrome = {
    windows: {
      getAll: async () => [
        {
          id: 10,
          type: "normal",
          focused: true,
          incognito: false,
          tabs: [
            { id: 101, index: 0, url: "https://example.com/", title: "Example", active: true },
            { id: 102, index: 1, url: "chrome://settings/", title: "Settings", active: false },
            { id: 103, index: 2, url: "file:///tmp/report.pdf", title: "Report", active: false }
          ]
        },
        {
          id: 11,
          type: "normal",
          focused: false,
          incognito: false,
          tabs: [{ id: 111, index: 0, url: "about:blank", title: "Blank", active: true }]
        },
        {
          id: 12,
          type: "normal",
          focused: false,
          incognito: true,
          tabs: [{ id: 121, index: 0, url: "https://private.example/", title: "Private", active: true }]
        }
      ]
    }
  };

  const { collectSnapshot } = await import("../apps/extension/dist/chrome-source/source/collect-snapshot.js");
  const snapshot = await collectSnapshot(globalThis.chrome);

  assert.equal(snapshot.windows.length, 1);
  assert.equal(snapshot.windows[0].sourceWindowId, 10);
  assert.deepEqual(snapshot.windows[0].tabs.map((tab) => tab.url), [
    "https://example.com/",
    "file:///tmp/report.pdf"
  ]);
  assert.equal(snapshot.windows[0].focused, true);
});

test("Chrome collector refuses to overwrite the last snapshot with an empty state", async () => {
  globalThis.chrome = {
    windows: {
      getAll: async () => [{
        id: 10,
        type: "normal",
        focused: true,
        incognito: false,
        tabs: [{ id: 101, index: 0, url: "chrome://settings/", title: "Settings", active: true }]
      }]
    }
  };

  const { collectSnapshot } = await import("../apps/extension/dist/chrome-source/source/collect-snapshot.js");
  await assert.rejects(
    () => collectSnapshot(globalThis.chrome),
    /between 1 and 128 windows|no replicable tabs/i
  );
});

test("destination stages every source window before removing old normal windows", async () => {
  const calls = [];
  let nextWindowId = 50;
  let nextTabId = 500;
  const newWindowTabs = new Map();

  const api = {
    windows: {
      getAll: async () => [
        { id: 1, type: "normal", incognito: false },
        { id: 2, type: "normal", incognito: false },
        { id: 3, type: "normal", incognito: true }
      ],
      create: async () => {
        const id = nextWindowId++;
        const initialTab = { id: nextTabId++, windowId: id, index: 0 };
        newWindowTabs.set(id, [initialTab]);
        calls.push(["create-window", id]);
        return { id };
      },
      update: async (id, properties) => {
        calls.push(["focus-window", id, properties]);
        return { id };
      },
      remove: async (id) => {
        calls.push(["remove-window", id]);
      }
    },
    tabs: {
      query: async ({ windowId }) => newWindowTabs.get(windowId) ?? [],
      update: async (id, properties) => {
        calls.push(["update-tab", id, properties]);
        return { id, ...properties };
      },
      create: async (properties) => {
        const tab = { id: nextTabId++, ...properties };
        newWindowTabs.get(properties.windowId).push(tab);
        calls.push(["create-tab", tab.id, properties]);
        return tab;
      }
    }
  };

  const { replaceWithSnapshot } = await import("../apps/extension/dist/chromium-destination/destination/reconcile.js");
  const result = await replaceWithSnapshot(sampleSnapshot(), api);

  assert.deepEqual(result, {
    windowsCreated: 1,
    tabsCreated: 2,
    oldWindowsRemoved: 2
  });
  const firstRemoval = calls.findIndex((call) => call[0] === "remove-window");
  const lastStagedTab = calls.findLastIndex((call) => call[0] === "create-tab" || call[0] === "update-tab");
  assert.ok(firstRemoval > lastStagedTab);
  assert.deepEqual(
    calls.filter((call) => call[0] === "remove-window").map((call) => call[1]),
    [1, 2]
  );
});

test("destination preserves old windows and rolls back staged windows if creating a tab fails", async () => {
  const removed = [];
  const api = {
    windows: {
      getAll: async () => [{ id: 1, type: "normal", incognito: false }],
      create: async () => ({ id: 50 }),
      remove: async (id) => { removed.push(id); },
      update: async () => ({ id: 50 })
    },
    tabs: {
      query: async () => [{ id: 501, windowId: 50, index: 0 }],
      update: async () => ({ id: 501 }),
      create: async () => { throw new Error("simulated tab creation failure"); }
    }
  };

  const { replaceWithSnapshot } = await import("../apps/extension/dist/chromium-destination/destination/reconcile.js");
  await assert.rejects(
    () => replaceWithSnapshot(sampleSnapshot(), api),
    /old tabs were preserved/
  );
  assert.deepEqual(removed, [50]);
});
