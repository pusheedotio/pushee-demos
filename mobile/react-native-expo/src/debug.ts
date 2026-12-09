// A tiny store for what the Status screen shows. Every SDK call goes through `run()` so a failure
// (no real app key, offline, no consent yet) lands here instead of crashing the app.
import type { PusheeNotification } from '@pushee/react-native-expo';
import { useSyncExternalStore } from 'react';

export type PermissionState = 'unknown' | 'granted' | 'denied';

export interface DebugState {
  permission: PermissionState;
  /** Pushee.init() finished: the SDK's stored state (consent, ...) can be read now. */
  ready: boolean;
  lastError: string | null;
  lastNotification: PusheeNotification | null;
  log: string[];
}

let state: DebugState = { permission: 'unknown', ready: false, lastError: null, lastNotification: null, log: [] };
const listeners = new Set<() => void>();

export function update(patch: Partial<DebugState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export function log(line: string) {
  update({ log: [`${new Date().toLocaleTimeString()}  ${line}`, ...state.log].slice(0, 40) });
}

export function useDebug(): DebugState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

/** Runs an SDK call, logs the result and records the error message for the Status screen. */
export async function run<T>(label: string, fn: () => Promise<T>): Promise<T | undefined> {
  try {
    const result = await fn();
    log(`${label}: ok`);
    return result;
  } catch (e) {
    const err = e as Error & { code?: string };
    const message = `${label}: ${err.code ? `[${err.code}] ` : ''}${err.message}`;
    log(message);
    update({ lastError: message });
    return undefined;
  }
}

/** Fire-and-forget variant: the SDK queues calls until the device is registered (and consent given). */
export function fire(label: string, fn: () => Promise<unknown>) {
  void run(label, fn);
}
