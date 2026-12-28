/** Protocol shared by browser extensions and the native messaging host. */

export const PROTOCOL_VERSION = 1;

export type BrowserRole = "source" | "destination";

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

export interface NativeRequest {
  protocolVersion: typeof PROTOCOL_VERSION;
  type: "snapshot.write" | "snapshot.read";
  snapshot?: BrowserSnapshot;
}

export interface NativeResponse {
  protocolVersion: typeof PROTOCOL_VERSION;
  ok: boolean;
  snapshot?: BrowserSnapshot;
  error?: string;
}
