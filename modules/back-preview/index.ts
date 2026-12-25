import { requireOptionalNativeModule } from "expo-modules-core";

type BackPreviewNativeModule = {
  apiVersion: () => number;
  setLeavesApp: (leaves: boolean) => Promise<boolean>;
};

// Optional: absent on iOS, and from an Android build made before it existed.
const native = requireOptionalNativeModule<BackPreviewNativeModule>("BackPreview");

/**
 * Tells Android whether the next back leaves the app, so that it can show the
 * Home Screen behind it as the gesture starts. False where it had no effect:
 * below Android 16, on iOS, and on a build without the module.
 */
export async function setLeavesApp(leaves: boolean): Promise<boolean> {
  return (await native?.setLeavesApp(leaves)) ?? false;
}
