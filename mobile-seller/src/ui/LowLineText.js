// Android cuts a text at the edge of its own box. Where the line is lower than the letters need
// (leading-none, big headings), the bottom of g, p and y goes missing; a browser draws it. Such a text
// gets that bit of height below, and its margin takes the same bit back, so nothing on the page moves.
import { useState } from "react";
import { PixelRatio, Text } from "react-native";

// Deep letters, and scripts such as Hindi with signs below the line.
const DEEP = /[gjpqy]|[^\u0000-\u024F\u2000-\u2BFF]/;

function hasDeepLetters(children) {
  if (typeof children === "string") return DEEP.test(children);
  if (Array.isArray(children)) return children.some(hasDeepLetters);
  return Boolean(children) && typeof children === "object";
}

const firstOf = (...values) => values.find((value) => value !== undefined) ?? 0;
const marginBelow = (style) => firstOf(style.marginBottom, style.marginVertical, style.margin);

/** The height missing below a text of this size and line height; 0 for nearly all texts. */
export function missingBelow(children, style, size, line) {
  const missing = size * 0.625 - line / 2; // Poppins goes deepest: 0.275 of its size below the baseline
  if (missing < 0.2 || style.textTransform === "uppercase" || typeof marginBelow(style) !== "number") return 0;
  // A painted box or a fixed height would change its look.
  if (style.backgroundColor || style.borderWidth || style.height !== undefined || style.minHeight !== undefined) return 0;
  return hasDeepLetters(children) ? Math.ceil(missing) : 0;
}

/** missing and line: see missingBelow; flat: the text's own style, flattened. */
export default function LowLineText({ missing, line, flat, style, numberOfLines, onTextLayout, ...props }) {
  const scale = PixelRatio.getFontScale(); // the phone's own text size setting
  const [height, setHeight] = useState(line * scale); // one line, until the phone has laid it out
  const measure = (event) => {
    const last = event.nativeEvent.lines.slice(0, numberOfLines || undefined).pop();
    if (last) setHeight((old) => (Math.abs(last.y + last.height - old) > 1 ? last.y + last.height : old));
    onTextLayout?.(event);
  };
  const padding =
    firstOf(flat.paddingTop, flat.paddingVertical, flat.padding) + firstOf(flat.paddingBottom, flat.paddingVertical, flat.padding);
  return (
    <Text
      {...props}
      numberOfLines={numberOfLines}
      onTextLayout={measure}
      style={[style, { minHeight: height + padding + missing * scale, marginBottom: marginBelow(flat) - missing * scale }]}
    />
  );
}
