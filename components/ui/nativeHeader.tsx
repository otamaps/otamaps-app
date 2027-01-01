import { PlatformSymbol } from "@/components/PlatformSymbol";
import { fonts } from "@/constants/typography";
import { Stack, useRouter } from "expo-router";
import type { AndroidSymbol, SFSymbol } from "expo-symbols";
import {
  createContext,
  useContext,
  useMemo,
  type ComponentProps,
  type ReactNode,
} from "react";
import { Platform, StyleSheet, View } from "react-native";
import type { ScrollEdgeEffect } from "react-native-screens";
import { AppText } from "./AppText";
import { Pressable } from "./Pressable";
import { BACKGROUND_KEY, useTheme, type Background } from "./theme";

/**
 * What a screen shows at the leading end of its bar in place of the back
 * button, when it is shown as one page of a tab rather than pushed onto it.
 *
 * The Wilma tab swaps its pages in place from a dropdown in that spot, using
 * the very screens that are also pushed from elsewhere with a back button.
 * A context rather than a prop, so those screens need not know which way
 * they were reached.
 */
const HeaderLeadContext = createContext<(() => ReactNode) | null>(null);
export const HeaderLeadProvider = HeaderLeadContext.Provider;

const IOS_26 =
  Platform.OS === "ios" && Number.parseInt(String(Platform.Version), 10) >= 26;

/** The height of iOS's navigation bar without a large title: 54 pt from iOS 26 on, 44 pt before. */
export const BAR_HEIGHT = IOS_26 ? 54 : 44;

type HeaderOptions = NonNullable<
  ComponentProps<typeof Stack.Screen>["options"]
>;

type Args = {
  title: string;
  /**
   * The page colour behind the content, applied without adding a view.
   *
   * At rest the bar is transparent and shows this through, so a full-bleed
   * list wants `card` — the colour of its own rows — rather than `flat`.
   * Anything else leaves a visibly darker band above the first row in dark
   * mode, which cannot be fixed from the bar's side (see below).
   */
  background?: Background;
  /**
   * The back chevron, on by default.
   *
   * A screen pushed across navigator boundaries — as rooms is, from the tabs
   * stack — mounts as the first route of its own stack, so the system's own
   * back button never appears however the screen was reached. Supplying one
   * covers both cases, and behaves identically to the system's where that
   * would have shown. A tab root passes `false`.
   */
  back?: boolean;
  /**
   * Off for a screen with no scroll view of its own to collapse it against
   * — a WebView-hosted document, say. Without a tracked scroll view the
   * large title has nothing to observe and simply stays expanded, eating
   * space from content that is usually the entire point of the screen.
   */
  large?: boolean;
  /**
   * Puts the title in the same row as the bar's buttons on iOS 26, where the
   * large title takes a row of its own beneath them. Beside a back chevron it
   * is the system's centred title. A tab root's bar is left without one, and
   * the screen puts a `BarRowTitle` at the top of its scroll view instead.
   *
   * UIKit's own `largeTitleDisplayMode = .inline` is not used: with a back
   * button it falls back to the row beneath, and react-native-screens does
   * not offer it. Android's title is always in this row. Before iOS 26 the
   * large title stays, as nothing there fades the rows behind a clear bar.
   */
  titleInBar?: boolean;
  /**
   * Whether swiping in from the screen's left edge goes back, on iOS. On by
   * default. A page whose selector is changed by swiping sideways turns it off
   * except while the first option is selected, so a swipe meant for the
   * selector cannot leave the page.
   */
  swipeBack?: boolean;
  /**
   * Adds the system search bar beneath the large title. Flat rather than a
   * nested object so that passing it inline cannot defeat the memoisation
   * below — an options object with a new identity each render makes
   * react-navigation reconfigure the native bar, and reinstall the search
   * controller, on every keystroke typed into it.
   */
  searchPlaceholder?: string;
  onSearch?: (text: string) => void;
  /**
   * A single trailing icon button — reply, send, compose. `disabled` dims
   * the icon rather than removing it, so the bar doesn't reflow the moment
   * the action becomes available.
   *
   * `unstable_headerRightItems` is iOS-only, so Android draws the same
   * button as a plain `headerRight` using `androidIcon`.
   */
  action?: {
    icon: SFSymbol;
    androidIcon: AndroidSymbol;
    onPress: () => void;
    accessibilityLabel: string;
    disabled?: boolean;
    /**
     * The one thing the screen is for, such as sending what was written. Only
     * that takes the accent: any other icon is the colour of the back chevron
     * across from it, or it pulls the eye from the page.
     */
    primary?: boolean;
  };
  /**
   * The bar's material at the top edge once content is underneath it.
   * Unset (the system default) everywhere else — see the note below on why
   * `hard` was rejected. A screen can still opt into `soft`'s gentler fade.
   */
  edgeEffect?: ScrollEdgeEffect;
};

/**
 * The options a screen on the platform navigation bar spreads onto its own
 * `Stack.Screen`, so the iOS 26 details below are settled once rather than
 * rediscovered per screen.
 *
 * ⚠️ The screen's scroll view must be its ROOT element. UIKit attaches the
 * large title, the search bar and the scroll-edge effect to the first scroll
 * view directly under the screen; wrap it in even a single
 * `<View style={{ flex: 1 }}>` and it finds nothing. The title then never
 * collapses, no glass appears, and the rows scroll under a floating title at
 * full opacity. That is why the background is set through `contentStyle`
 * here instead of by a wrapper — there is no wrapper to put it on.
 *
 * ⚠️ On iOS the bar's own background cannot be set. `headerStyle.backgroundColor`,
 * `headerLargeStyle` and `headerTransparent` each make the large title
 * vanish at rest — the space stays reserved and the text does not draw.
 * Tested with explicit `headerLargeTitleStyle.color`, and with
 * `scrollEdgeEffects` removed, in case it was an interaction; it is not.
 * The bar therefore keeps the system's colour. Match it from the content
 * side instead: the bar shows `contentStyle` through, so a screen whose
 * rows are `card` passes `background: "card"` and the band disappears.
 */
export function useNativeHeader({
  title,
  background = "page",
  large: largeArg = true,
  titleInBar: titleInBarArg = false,
  swipeBack = true,
  searchPlaceholder,
  onSearch,
  action,
  edgeEffect,
  back: backArg = true,
}: Args): HeaderOptions {
  const theme = useTheme();
  const router = useRouter();
  const lead = useContext(HeaderLeadContext);
  const back = backArg && !lead;
  const titleInBar = titleInBarArg && IOS_26;
  const large = largeArg && !titleInBar;
  const actionColour = action?.disabled ? theme.textFaint : action?.primary ? theme.accent : theme.text;

  return useMemo(
    () => ({
      headerShown: true,
      title,
      headerLargeTitle: large,
      // A screen given a lead in place of its back button (the Wilma tab's
      // pages) is a view switched in place, not a page pushed on a stack, so
      // a swipe from the edge must not take it back either.
      gestureEnabled: swipeBack && !lead,
      headerBackButtonDisplayMode: "minimal" as const,
      // The system's 1px hairline under the bar is its own hard edge no
      // matter how well `contentStyle` matches the content's color — every
      // screen here wants the header to read as sitting on the content, not
      // divided from it by a line.
      headerShadowVisible: false,
      contentStyle: { backgroundColor: theme[BACKGROUND_KEY[background]] },
      // Android's bar never shows the page through: it was white over a grey
      // page, and a white card at the top of the page ran into it. It has no
      // large title to lose, so there the bar is simply given the page's colour.
      ...(Platform.OS === "android"
        ? {
            headerStyle: { backgroundColor: theme[BACKGROUND_KEY[background]] },
          }
        : {}),

      // Set explicitly rather than derived, so the title cannot pick up the
      // back button's tint and the two stay independently adjustable.
      headerTintColor: theme.accent,
      // Android's bar sets its title in Roboto unless told otherwise, over a
      // page in Figtree. The face is named, as a weight alone would be faked.
      headerTitleStyle: {
        color: theme.text,
        ...(Platform.OS === "android" ? fonts.semiBold : {}),
      },

      // Unset by default rather than `hard`: `hard` draws its backdrop at the
      // top edge whether or not anything is under it, so at rest it read as a
      // grey bar across the width behind the back chevron, growing into the
      // whole bar on scroll. It was only ever reached for because the rows
      // were showing through the bar — which turned out to be the navigation
      // bar not tracking the scroll view at all (see above), not the edge
      // effect. With that fixed the system default is already right for most
      // screens: nothing at the top, its own material once content is
      // underneath. `edgeEffect` lets one opt into `soft` where that reads
      // better than the system's choice.
      ...(edgeEffect ? { scrollEdgeEffects: { top: edgeEffect } } : {}),

      // The system default of 34pt leaves a long Finnish title no margin at
      // all — "Huoneet" runs the full width.
      ...(large
        ? { headerLargeTitleStyle: { fontSize: 30, color: theme.text } }
        : {}),

      // Without a large title the router gives the bar an opaque background,
      // and the content is cut off along a hard line under it. Transparent, as
      // it already is with one, leaves the edge to iOS 26's own soft fade.
      ...(titleInBar ? { headerTransparent: true } : {}),
      // Blank, or the system would print the title in the centre too.
      ...(titleInBar && !back && !lead ? { headerTitle: "" } : {}),

      ...(back
        ? {
            // A real bar button item rather than a React `headerLeft`: iOS 26
            // wraps custom header views in the shared glass capsule, and
            // `hidesSharedBackground` — the only way off it — exists on the
            // native item alone. The chevron is then drawn by the system at
            // the size and weight it uses for its own back button.
            unstable_headerLeftItems: () => [
              {
                type: "button" as const,
                label: "",
                icon: {
                  type: "sfSymbol" as const,
                  name: "chevron.left" as const,
                },
                onPress: () => router.back(),
                tintColor: theme.text,
                hidesSharedBackground: true,
              },
            ],
          }
        : {}),

      // `unstable_headerLeftItems` is iOS-only, so Android never drew the
      // chevron above. Draw our own through `headerLeft` and hide the system
      // arrow, so the screen has exactly one back button whether or not its
      // stack has a previous route.
      ...(back && Platform.OS === "android"
        ? {
            headerBackVisible: false,
            headerLeft: () => (
              <Pressable
                onPress={() => router.back()}
                accessibilityRole="button"
                accessibilityLabel="Takaisin"
                hitSlop={8}
                inBar
                style={{ marginRight: 16 }}
              >
                <PlatformSymbol
                  ios="chevron.left"
                  android="arrow_back"
                  size={24}
                  tintColor={theme.text}
                />
              </Pressable>
            ),
          }
        : {}),

      ...(lead ? { headerLeft: lead } : {}),

      ...(searchPlaceholder && onSearch
        ? {
            headerSearchBarOptions: {
              // iOS 26 resolves `automatic` to `integrated`, folding the field
              // into the bar — which renders nothing whatsoever on a screen
              // that has no other bar items.
              placement: "stacked" as const,
              placeholder: searchPlaceholder,
              onChangeText: (event: { nativeEvent: { text: string } }) =>
                onSearch(event.nativeEvent.text),
              hideWhenScrolling: false,
              autoCapitalize: "none" as const,
            },
          }
        : {}),

      ...(action && Platform.OS === "android"
        ? {
            headerRight: () => (
              <Pressable
                onPress={action.onPress}
                disabled={action.disabled}
                accessibilityRole="button"
                accessibilityLabel={action.accessibilityLabel}
                hitSlop={8}
                inBar
              >
                <PlatformSymbol
                  ios={action.icon}
                  android={action.androidIcon}
                  size={24}
                  tintColor={actionColour}
                />
              </Pressable>
            ),
          }
        : {}),

      ...(action && Platform.OS === "ios"
        ? {
            unstable_headerRightItems: () => [
              {
                type: "button" as const,
                label: "",
                icon: { type: "sfSymbol" as const, name: action.icon },
                onPress: action.onPress,
                tintColor: actionColour,
                disabled: action.disabled,
                accessibilityLabel: action.accessibilityLabel,
                hidesSharedBackground: true,
              },
            ],
          }
        : {}),
    }),
    [
      title,
      background,
      back,
      lead,
      large,
      titleInBar,
      swipeBack,
      searchPlaceholder,
      onSearch,
      action,
      actionColour,
      edgeEffect,
      theme,
      router,
    ],
  );
}

/**
 * A tab root's title, level with the buttons in its bar. The first thing in
 * the header of a scroll view whose screen passes `titleInBar`; it takes no
 * space of its own, being drawn up in the inset the bar leaves above it.
 *
 * Part of the content, so it scrolls away and leaves the buttons floating, as
 * titles do in the App Store. As a custom item in the bar it stayed put while
 * the rows ran straight through it: with no title of its own, iOS 26 fades
 * the content behind the status bar alone.
 */
export function BarRowTitle({ children }: { children: string }) {
  if (!IOS_26) return null;
  return (
    <View style={styles.barRow}>
      <AppText
        variant="heading2"
        accessibilityRole="header"
        numberOfLines={1}
        // The buttons beside it do not grow, so it may only grow as far as
        // the row still holds it.
        maxFontSizeMultiplier={1.2}
      >
        {children}
      </AppText>
    </View>
  );
}

/** The bar's buttons: 44 pt tall, at the top of its height. */
const BAR_BUTTON_HEIGHT = 44;

const styles = StyleSheet.create({
  barRow: {
    height: BAR_BUTTON_HEIGHT,
    marginTop: -BAR_HEIGHT,
    marginBottom: BAR_HEIGHT - BAR_BUTTON_HEIGHT,
    paddingHorizontal: 16,
    justifyContent: "center",
  },
});
