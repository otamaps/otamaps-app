import { PlatformSymbol } from "@/components/PlatformSymbol";
import { Platform } from "react-native";

/**
 * The small arrow at the end of a row that opens something. iOS only: an
 * Android list row carries none, and answers the touch with a ripple instead.
 */
export function DisclosureArrow({ size, color }: { size: number; color: string }) {
  if (Platform.OS === "android") return null;
  return (
    <PlatformSymbol
      ios="chevron.right"
      android="chevron_right"
      size={size}
      weight="semibold"
      tintColor={color}
    />
  );
}
