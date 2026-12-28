// TextInput with the web's focus ring (box-shadow). The ring sits on a View around the field: when a
// boxShadow comes or goes on the TextInput itself, React Native sets a new background on Android and
// EditText takes back its own padding (10 dp at the top), so the typed text slides down and is cut or
// not visible at all.
import { forwardRef, useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";

const OUTER = /^(margin|flex|width$|alignSelf$)/; // the field's place on the page belongs to the View

const RingInput = forwardRef(function RingInput({ ring, focusStyle, style, onFocus, onBlur, ...props }, ref) {
  const [focused, setFocused] = useState(false);
  const field = StyleSheet.flatten(style) || {};
  const outer = { borderRadius: field.borderRadius };
  const inner = {};
  Object.keys(field).forEach((key) => {
    (OUTER.test(key) ? outer : inner)[key] = field[key];
  });
  return (
    // collapsable: Android would create the View only with the ring, and then without its rounded corners
    <View collapsable={false} style={[outer, focused && { boxShadow: ring }]}>
      <TextInput
        {...props}
        ref={ref}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[inner, focused && focusStyle]}
      />
    </View>
  );
});

export default RingInput;
