import { WilmaMenu, WilmaMenuButton } from "@/components/home/WilmaMenu";
import { HeaderLeadProvider } from "@/components/ui/nativeHeader";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { Stack } from "expo-router";
import { useCallback, useState } from "react";
import { Platform } from "react-native";

/**
 * The Wilma tab is a stack so that its pages sit under a real navigation
 * bar — large title, bar buttons, the scroll-edge glass.
 *
 * On iOS its pages are switched in place: the "Wilma ⌄" dropdown at the
 * leading end of the bar puts the chosen page over the timetable, or in place
 * of the page already there, with no transition, so the day view, grades,
 * news and the rest read as views of one page — as a mailbox picker does in
 * Mail. Each page is the same screen that is pushed, with a back button, from
 * anywhere else; the lead provider below is what gives it the dropdown
 * instead, and with no back button there is no swipe back either.
 *
 * The timetable is the stack's fixed root (`initialRouteName`), so it stays
 * mounted under the other pages, and tapping the tab again pops back to it.
 *
 * Android keeps its own pattern: the ⋮ button opens a page of the
 * destinations, and each is pushed with a back arrow.
 *
 * The provider for the lesson's sheet is out here for the same reason as the
 * friends tab's: in the screen it would put a view beside the scroll view.
 */
export const unstable_settings = { initialRouteName: "index" };

export default function HomeLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const lead = useCallback(() => <WilmaMenuButton onPress={() => setMenuOpen(true)} />, []);

  if (Platform.OS !== "ios") {
    return (
      <BottomSheetModalProvider>
        <Stack />
      </BottomSheetModalProvider>
    );
  }

  return (
    <HeaderLeadProvider value={lead}>
      <BottomSheetModalProvider>
        <Stack screenOptions={{ animation: "none" }} />
      </BottomSheetModalProvider>
      <WilmaMenu open={menuOpen} onClose={() => setMenuOpen(false)} />
    </HeaderLeadProvider>
  );
}
