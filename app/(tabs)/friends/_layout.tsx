import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { Stack } from "expo-router";

/**
 * A stack, for the native bar over the list. The provider for the friend's
 * sheet is out here rather than in the screen: there it would put a view
 * beside the list, which has to be the screen's root for the large title.
 */
export default function FriendsTabLayout() {
  return (
    <BottomSheetModalProvider>
      <Stack />
    </BottomSheetModalProvider>
  );
}
