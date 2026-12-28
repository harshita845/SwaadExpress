// Small shadcn-style primitives from Frontend/src/modules/Food/components/ui.
import { useEffect, useState } from "react";
import { Animated, Platform, Pressable, StyleSheet, TextInput, View } from "react-native";
import { useTheme } from "../../theme/ThemeContext";
import { fontFamilyByWeight, radius, shadow } from "../../theme/tokens";
import Text from "./Text";

// card.tsx: rounded-xl border py-6 shadow-sm.
export function Card({ style, children, ...props }) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.card, borderColor: colors.border },
        style,
      ]}
      {...props}
    >
      {children}
    </View>
  );
}

// badge.tsx: rounded-md px-2 py-0.5 text-xs font-medium.
export function Badge({ variant = "default", style, textStyle, children }) {
  const { colors } = useTheme();
  const v = {
    default: { bg: colors.primary, fg: colors.primaryForeground, border: "transparent" },
    secondary: { bg: colors.secondary, fg: "#ffffff", border: "transparent" },
    destructive: { bg: colors.destructive, fg: "#ffffff", border: "transparent" },
    outline: { bg: "transparent", fg: colors.text, border: colors.border },
  }[variant];
  return (
    <View style={[styles.badge, { backgroundColor: v.bg, borderColor: v.border }, style]}>
      {typeof children === "string" || typeof children === "number" ? (
        <Text style={[{ color: v.fg, fontSize: 12, fontWeight: "500" }, textStyle]}>{children}</Text>
      ) : (
        children
      )}
    </View>
  );
}

// input.tsx: h-9 rounded-md border px-3 text-base.
export function Input({ style, ...props }) {
  const { colors } = useTheme();
  return (
    <TextInput
      placeholderTextColor={colors.textMuted}
      selectionColor={colors.primary}
      style={[
        styles.input,
        {
          borderColor: colors.input,
          color: colors.text,
          backgroundColor: colors.dark ? "rgba(39,39,42,0.3)" : "transparent",
        },
        style,
      ]}
      {...props}
    />
  );
}

export function Divider({ style }) {
  const { colors } = useTheme();
  return <View style={[{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border }, style]} />;
}

// skeleton.tsx: bg-accent animate-pulse rounded-md.
export function Skeleton({ style }) {
  const { colors } = useTheme();
  const opacity = useState(() => new Animated.Value(1))[0];
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.5, duration: 1000, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: 1000, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);
  return (
    <Animated.View
      style={[
        { backgroundColor: colors.dark ? "#1e2939" : "#e5e7eb", borderRadius: radius.md, opacity },
        style,
      ]}
    />
  );
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

// framer-motion whileTap={{ scale }} -> pressable scale. The Pressable itself
// carries the style so width/flex/self-alignment behave like the web element.
export function ScalePressable({ scaleTo = 0.97, style, children, onPressIn, onPressOut, ...props }) {
  const [scale] = useState(() => new Animated.Value(1));
  const to = (v) => Animated.spring(scale, { toValue: v, useNativeDriver: true, speed: 50, bounciness: 0 }).start();
  return (
    <AnimatedPressable
      onPressIn={(e) => {
        to(scaleTo);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        to(1);
        onPressOut?.(e);
      }}
      style={[style, { transform: [{ scale }] }]}
      {...props}
    >
      {children}
    </AnimatedPressable>
  );
}

// switch.tsx look (h-5 w-9 rounded-full, primary when checked).
export function Switch({ value, onValueChange, disabled }) {
  const { colors } = useTheme();
  const x = useState(() => new Animated.Value(value ? 1 : 0))[0];
  useEffect(() => {
    Animated.timing(x, { toValue: value ? 1 : 0, duration: 150, useNativeDriver: true }).start();
  }, [value, x]);
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: Boolean(value), disabled }}
      disabled={disabled}
      onPress={() => onValueChange?.(!value)}
      style={[
        styles.switchTrack,
        { backgroundColor: value ? colors.primary : colors.input, opacity: disabled ? 0.5 : 1 },
      ]}
    >
      <Animated.View
        style={[
          styles.switchThumb,
          { transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [0, 16] }) }] },
        ]}
      />
    </Pressable>
  );
}

// Veg / non-veg marker used on menu items (green or red square with dot).
export function VegMark({ isVeg, size = 14 }) {
  const color = isVeg ? "#00a63e" : "#dc2626";
  return (
    <View style={[styles.vegBox, { width: size, height: size, borderColor: color }]}>
      <View style={{ width: size / 2, height: size / 2, borderRadius: size, backgroundColor: color }} />
    </View>
  );
}

// useDelayedLoading: only show a loader if loading lasts longer than `delay` ms.
export function useDelayedLoading(loading, delay = 300) {
  const [elapsed, setElapsed] = useState(false);
  const [prevLoading, setPrevLoading] = useState(loading);
  if (loading !== prevLoading) {
    setPrevLoading(loading);
    setElapsed(false);
  }
  useEffect(() => {
    if (!loading) return undefined;
    const t = setTimeout(() => setElapsed(true), delay);
    return () => clearTimeout(t);
  }, [loading, delay]);
  return loading && elapsed;
}

export const inputFont = { fontFamily: fontFamilyByWeight["400"] };

// The web's `grayscale` class (closed restaurants, out-of-service pages, disabled options).
// Android draws it with the grayscale filter. iOS ignores that filter (React Native runs it only
// behind the enableSwiftUIBasedFilters flag, which is off), so there a neutral layer in
// "saturation" blend mode drains the colour from everything under it, as CSS grayscale does.
// The blend only sees the container's children, not the container's own background: where
// nothing else is under the layer, its own colour shows. So it takes the container's background
// colour (any neutral colour greys equally well).
const IOS = Platform.OS === "ios";

/** Style for the greyed container on Android (null on iOS, which uses GrayscaleLayer). */
export const grayscaleFilter = (amount = 1) => (IOS ? null : { filter: [{ grayscale: amount }] });

/**
 * The iOS greying layer: render it as the container's last child (nothing on Android).
 * color: the container's background colour (white by default).
 * radius: corner radius, for containers that don't clip their children.
 */
export function GrayscaleLayer({ amount = 1, color = "#ffffff", radius: cornerRadius }) {
  if (!IOS) return null;
  return (
    <View
      pointerEvents="none"
      style={[grayscaleStyles.layer, { backgroundColor: color, opacity: amount, borderRadius: cornerRadius }]}
    />
  );
}

/**
 * A View whose content turns grey when `enabled`. amount: 0..1, like grayscale-[0.8] (default 1).
 * color: the background behind the content (the page colour). style: the container's style (put
 * the opacity of `grayscale opacity-75` here).
 */
export function Grayscale({ enabled = true, amount = 1, color, radius: cornerRadius, style, children, ...props }) {
  return (
    <View style={[style, enabled ? grayscaleFilter(amount) : null]} {...props}>
      {children}
      {enabled ? <GrayscaleLayer amount={amount} color={color} radius={cornerRadius} /> : null}
    </View>
  );
}

const grayscaleStyles = StyleSheet.create({
  layer: {
    ...StyleSheet.absoluteFill,
    zIndex: 1000,
    mixBlendMode: "saturation",
  },
});

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.xl,
    borderWidth: 1,
    paddingVertical: 24,
    ...shadow.sm,
  },
  badge: {
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 2,
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  input: {
    height: 36,
    paddingVertical: 0,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 16,
    ...inputFont,
  },
  switchTrack: { width: 36, height: 20, borderRadius: 999, padding: 2, justifyContent: "center" },
  switchThumb: { width: 16, height: 16, borderRadius: 999, backgroundColor: "#ffffff", ...shadow.sm },
  vegBox: { borderWidth: 1.5, borderRadius: 3, alignItems: "center", justifyContent: "center" },
});
