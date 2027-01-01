import { Platform, requireOptionalNativeModule, type NativeModule } from "expo-modules-core";

export type BeaconWakeStatus = {
  /** "Always" and exact location are both allowed, and the phone can do it. */
  allowed?: boolean;
  watching?: number;
  wakeCount?: number;
  /** Epoch milliseconds, 0 for never. */
  lastWakeAt?: number;
};

type BeaconWakeEvents = { onWake: () => void };

declare class BeaconWakeNativeModule extends NativeModule<BeaconWakeEvents> {
  apiVersion(): number;
  watch(uuid: string, major: number, minors: number[]): Promise<void>;
  stop(): Promise<void>;
  status(): Promise<BeaconWakeStatus>;
}

// Optional so that an update over the air to a build made before the module
// existed loads. Android has no use for it: its foreground service scans on.
const native =
  Platform.OS === "ios"
    ? requireOptionalNativeModule<BeaconWakeNativeModule>("BeaconWake")
    : null;

export const canWakeForBeacons = native !== null;

export async function watchBeacons(uuid: string, major: number, minors: number[]): Promise<void> {
  await native?.watch(uuid, major, minors);
}

export async function stopWatchingBeacons(): Promise<void> {
  await native?.stop();
}

export async function getBeaconWakeStatus(): Promise<BeaconWakeStatus | null> {
  return native ? native.status() : null;
}

/** iOS has woken the app near a beacon, and gives it some seconds. */
export function onBeaconWake(listener: () => void): void {
  native?.addListener("onWake", listener);
}
