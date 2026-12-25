import { useMemo, useRef } from "react";
import {
  codegenNativeCommands,
  Platform,
  Pressable as NativePressable,
  StyleSheet,
  TouchableNativeFeedback,
  View,
  type GestureResponderEvent,
  type HostComponent,
  type PressableProps,
  type ViewProps,
  type ViewStyle,
} from "react-native";
import { radii } from "@/constants/theme";
import { useTheme } from "./theme";

type Props = PressableProps & {
  ref?: React.Ref<View>;
  /**
   * The corners of Android's ripple, for a button whose rounded shape is
   * drawn by something inside it. Read from the button's own style if left out.
   */
  rippleRadius?: number;
  /**
   * An icon in the native top bar. Android's bar cuts off whatever reaches
   * out of a button in it, so this ripple is drawn on the bar behind instead.
   */
  inBar?: boolean;
};

type RippleView = React.ComponentRef<HostComponent<ViewProps>>;

/** What `android_ripple` itself calls, and `View` does not expose. */
const Commands = codegenNativeCommands<{
  hotspotUpdate: (view: RippleView, x: number, y: number) => void;
  setPressed: (view: RippleView, pressed: boolean) => void;
}>({ supportedCommands: ["hotspotUpdate", "setPressed"] });

/**
 * `Pressable`, answering a touch as the platform does: on Android with a
 * ripple, on iOS with whatever `pressed` style it is given. Android ignores
 * that style, as a fade under a ripple is two answers to one touch.
 *
 * `android_ripple` is not used, because it cannot round its corners: the
 * ripple fills the button's square bounds, and `overflow: "hidden"` clips
 * only a view's children. So the ripple is drawn by a child of its own, in a
 * rounded one that clips it.
 *
 * A bare icon or word has no shape for a ripple to fill. With a `hitSlop` it
 * gets a round one that reaches as far as the touch does, which is Material's
 * icon button and text button.
 */
export function Pressable(props: Props) {
  if (Platform.OS !== "android") {
    const { rippleRadius: _radius, inBar: _inBar, ...rest } = props;
    return <NativePressable {...rest} />;
  }
  return <RipplePressable {...props} />;
}

function RipplePressable({
  rippleRadius,
  inBar = false,
  style,
  children,
  onPressIn,
  onPressMove,
  onPressOut,
  ...rest
}: Props) {
  const { ripple } = useTheme();
  const rippleRef = useRef<RippleView>(null);
  const background = useMemo(
    () => TouchableNativeFeedback.Ripple(ripple, inBar, inBar ? (rippleRadius ?? BAR_RIPPLE_RADIUS) : undefined),
    [inBar, ripple, rippleRadius],
  );

  const still = { pressed: false, hovered: false };
  const resting = StyleSheet.flatten(typeof style === "function" ? style(still) : style) ?? {};
  const shape = rippleShape(resting, rippleRadius, rest.hitSlop);

  const moveTo = (event: GestureResponderEvent) => {
    const { locationX, locationY } = event.nativeEvent;
    if (rippleRef.current) {
      Commands.hotspotUpdate(rippleRef.current, locationX ?? 0, locationY ?? 0);
    }
  };

  return (
    <NativePressable
      {...rest}
      style={resting}
      onPressIn={(event) => {
        moveTo(event);
        if (rippleRef.current) Commands.setPressed(rippleRef.current, true);
        onPressIn?.(event);
      }}
      onPressMove={(event) => {
        moveTo(event);
        onPressMove?.(event);
      }}
      onPressOut={(event) => {
        if (rippleRef.current) Commands.setPressed(rippleRef.current, false);
        onPressOut?.(event);
      }}
    >
      {(state) => (
        <>
          {typeof children === "function" ? children(state) : children}
          <View pointerEvents="none" style={inBar ? StyleSheet.absoluteFill : [styles.clip, shape]}>
            <View
              ref={rippleRef}
              collapsable={false}
              style={StyleSheet.absoluteFill}
              {...{ nativeBackgroundAndroid: background }}
            />
          </View>
        </>
      )}
    </NativePressable>
  );
}

/** Material's 40dp circle behind an icon. */
const BAR_RIPPLE_RADIUS = 20;

const CORNERS = [
  "borderRadius",
  "borderTopLeftRadius",
  "borderTopRightRadius",
  "borderBottomLeftRadius",
  "borderBottomRightRadius",
] as const;

function rippleShape(
  style: ViewStyle,
  rippleRadius: number | undefined,
  hitSlop: PressableProps["hitSlop"],
): ViewStyle {
  if (rippleRadius !== undefined) return { ...EDGES, borderRadius: rippleRadius };

  const corners = CORNERS.filter((corner) => style[corner] !== undefined);
  if (corners.length > 0) {
    // Out over the border, so the ripple's corners are the button's own
    // rather than a tighter curve inside them.
    const inset = -(style.borderWidth ?? 0);
    return {
      top: inset,
      left: inset,
      right: inset,
      bottom: inset,
      ...Object.fromEntries(corners.map((corner) => [corner, style[corner]])),
    };
  }

  if (typeof hitSlop === "number" && !style.backgroundColor) {
    const out = -hitSlop;
    return { top: out, left: out, right: out, bottom: out, borderRadius: radii.pill };
  }
  return EDGES;
}

const EDGES: ViewStyle = { top: 0, left: 0, right: 0, bottom: 0 };

const styles = StyleSheet.create({
  clip: { position: "absolute", overflow: "hidden" },
});
