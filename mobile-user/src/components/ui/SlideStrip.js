// Slides that follow the finger (web: components/user/SlideStrip.jsx). After the last one comes the
// first again. children(i, near): slide i; near is false while its picture need not be loaded yet.
// every: change by themselves after so many ms, only while on the screen and never under a finger.
// swipe={false}: for a slider inside a row that is swiped as a whole.
// onChange(i): the slide now shown (pass a stable function). ref.show(i): go to a slide.
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { AppState, Dimensions, ScrollView, StyleSheet, View } from "react-native";

const SETTLED_MS = 800;

/** Calls `then` when at least half of the view is inside the window. */
function ifSeen(view, then) {
  view?.measureInWindow((x, y, width, height) => {
    const screen = Dimensions.get("window");
    const wide = Math.min(x + width, screen.width) - Math.max(x, 0);
    const high = Math.min(y + height, screen.height) - Math.max(y, 0);
    if (width && height && wide >= width / 2 && high >= height / 2) then();
  });
}

export default function SlideStrip({ ref, count, every = 0, swipe = true, onChange, children }) {
  const many = count > 1;
  const frame = useRef(null);
  const box = useRef(null);
  const touching = useRef(false);
  const dragging = useRef(false);
  const restTimer = useRef(null);
  const [size, setSize] = useState(null);
  // One more than the slides: the copy of the first one at the end.
  const [position, setPosition] = useState(0);
  const [loadedTo, setLoadedTo] = useState(0);
  const asked = useRef(0); // the same as loadedTo, for the timers
  const width = size?.width || 0;
  const index = many ? position % count : 0;

  useEffect(() => {
    onChange?.(index);
  }, [index, onChange]);
  useEffect(() => () => clearTimeout(restTimer.current), []);

  const loadNext = useCallback(() => {
    asked.current = Math.max(asked.current, position + 1);
    setLoadedTo(asked.current);
  }, [position]);

  const show = useCallback((i, animated = true) => box.current?.scrollTo({ x: i * width, y: 0, animated }), [width]);
  useImperativeHandle(ref, () => ({ show }), [show]);

  useFocusEffect(
    useCallback(() => {
      if (!many || !width || (!every && !swipe)) return undefined;
      const settled = setTimeout(() => ifSeen(frame.current, loadNext), SETTLED_MS);
      const timer = every
        ? setInterval(() => {
            if (touching.current || dragging.current || AppState.currentState !== "active") return;
            ifSeen(frame.current, () => {
              // A picture that was not asked for yet gets this turn to load.
              if (asked.current > position) show(position + 1);
              else loadNext();
            });
          }, every)
        : null;
      return () => {
        clearTimeout(settled);
        clearInterval(timer);
      };
    }, [every, loadNext, many, position, show, swipe, width]),
  );

  // Once it rests on the copy at the end, it continues from the real first slide.
  const restSoon = (at) => {
    clearTimeout(restTimer.current);
    if (at < count) return;
    restTimer.current = setTimeout(() => {
      if (!touching.current && !dragging.current) show(0, false);
    }, 150);
  };
  const onScroll = (e) => {
    const at = Math.round(e.nativeEvent.contentOffset.x / width);
    if (at !== position) setPosition(at);
    restSoon(at);
  };
  const letGo = () => {
    touching.current = false;
    restSoon(position);
  };

  const onLayout = (e) => {
    const { width: w, height: h } = e.nativeEvent.layout;
    setSize((old) => (old && old.width === w && old.height === h ? old : { width: w, height: h }));
  };

  return (
    <View ref={frame} collapsable={false} style={styles.fill} onLayout={onLayout}>
      {!many ? (
        count > 0 && children(0, true)
      ) : size ? (
        <ScrollView
          ref={box}
          horizontal
          pagingEnabled
          nestedScrollEnabled
          scrollEnabled={swipe}
          showsHorizontalScrollIndicator={false}
          overScrollMode="never"
          scrollEventThrottle={16}
          onScroll={onScroll}
          onTouchStart={() => {
            touching.current = true;
            if (swipe) loadNext();
          }}
          onTouchEnd={letGo}
          onTouchCancel={letGo}
          onScrollBeginDrag={() => {
            dragging.current = true;
          }}
          onScrollEndDrag={() => {
            dragging.current = false;
            restSoon(position);
          }}
        >
          {Array.from({ length: count + 1 }, (_, i) => (
            <View
              key={i}
              style={[styles.slide, size]}
              accessibilityElementsHidden={i === count}
              importantForAccessibility={i === count ? "no-hide-descendants" : "auto"}
            >
              {children(i % count, i <= loadedTo)}
            </View>
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { width: "100%", height: "100%" },
  slide: { overflow: "hidden" },
});
