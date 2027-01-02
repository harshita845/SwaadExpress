// Native Grocery/shared/ui.jsx: the same pieces with the same props, drawn with React Native.
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { ArrowLeft, ChevronLeft, ChevronRight, Inbox, Search, X } from "lucide-react-native";
import { createContext, isValidElement, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Modal as RNModal,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput as RNTextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { STATUS, count } from "../lib/format";
import Text from "./Text";
import { toast } from "./Toast";
import { amber, bronze, colors, gold, goldGradient, green, radius, red, shadow, slate } from "./theme";

export { default as Text } from "./Text";
export { toast } from "./Toast";

/** Strings and numbers in a cell or a fact are wrapped in Text; elements are used as they are. */
const asText = (value, props) => (isValidElement(value) || value === null || value === undefined || value === false ? value || null : <Text {...props}>{String(value)}</Text>);

/* ---------- page frame ---------- */

export function goBack(to) {
  if (router.canGoBack()) router.back();
  else router.replace(to);
}

export function Page({ title, subtitle, back, actions, children, scroll = true, footer }) {
  const head = (
    <View style={styles.head}>
      <View style={{ flexShrink: 1, flexDirection: "row", alignItems: "center", gap: 10 }}>
        {back ? (
          <Pressable accessibilityLabel="Back" onPress={() => goBack(back)} style={({ pressed }) => [styles.back, pressed && { backgroundColor: gold[50] }]}>
            <ArrowLeft size={16} color={slate[600]} />
          </Pressable>
        ) : null}
        <View style={{ flexShrink: 1 }}>
          <Text size={18} weight={700} style={{ lineHeight: 22.5 }}>{title}</Text>
          {subtitle ? <Text size={12} color={slate[500]}>{subtitle}</Text> : null}
        </View>
      </View>
      {actions ? <View style={styles.actions}>{actions}</View> : null}
    </View>
  );
  if (!scroll) {
    return (
      <View style={{ flex: 1, padding: 16, gap: 16 }}>
        {head}
        {children}
        {footer}
      </View>
    );
  }
  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: footer ? 96 : 32 }} keyboardShouldPersistTaps="handled">
        {head}
        {children}
      </ScrollView>
      {footer}
    </View>
  );
}

export function Card({ title, actions, style, children, flush = false }) {
  return (
    <View style={[styles.card, style]}>
      {title ? (
        <View style={styles.cardHead}>
          <Text size={14} weight={600} style={{ flexShrink: 1 }}>{title}</Text>
          {actions}
        </View>
      ) : null}
      <View style={flush ? { paddingTop: 12 } : { padding: 16 }}>{children}</View>
    </View>
  );
}

/* ---------- buttons ---------- */

const BUTTON = {
  default: { bg: "#F7DF8D", fg: "#17130B", border: "rgba(212,175,55,0.4)", pressed: "#EDD06B", weight: 700, gradient: true },
  primary: { bg: colors.primary, fg: "#FFFFFF", border: colors.primary, pressed: gold[700] },
  destructive: { bg: red[600], fg: "#FFFFFF", border: red[600], pressed: red[700] },
  outline: { bg: "#FAF8F3", fg: "#17130B", border: colors.input, pressed: gold[100] },
  ghost: { bg: "transparent", fg: colors.text, border: "transparent", pressed: gold[50] },
  link: { bg: "transparent", fg: colors.primary, border: "transparent", pressed: "transparent" },
};
// px: padding without and with an icon
const SIZE = {
  default: { h: 36, px: [16, 12] },
  xs: { h: 28, px: [10, 10], gap: 6, text: 12 },
  sm: { h: 32, px: [12, 10], gap: 6 },
  lg: { h: 40, px: [24, 16] },
  icon: { h: 36, px: [0, 0], w: 36 },
};

/**
 * variant: default | primary (the web's links) | outline | ghost | destructive | link; size: default | xs | sm | lg | icon.
 * `icon` is a lucide component drawn before the label. `submit` sends the surrounding <Form>.
 */
export function Button({ variant = "default", size = "default", busy, disabled, onPress, icon: Icon, iconAfter: After, children, style, color, submit, full, accessibilityLabel }) {
  const form = useContext(FormContext);
  const v = BUTTON[variant] || BUTTON.default;
  const s = SIZE[size] || SIZE.default;
  const off = disabled || Boolean(busy);
  const fg = color || v.fg;
  const press = (event) => {
    if (submit && form) form.submit();
    else onPress?.(event);
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: off, busy: Boolean(busy) }}
      disabled={off}
      onPress={press}
      hitSlop={{ top: Math.max(0, 40 - s.h) / 2, bottom: Math.max(0, 40 - s.h) / 2 }}
      style={({ pressed }) => [
        styles.button,
        { minHeight: s.h, gap: s.gap || 8, paddingHorizontal: s.px[Icon || After || busy ? 1 : 0], backgroundColor: pressed ? v.pressed : v.bg, borderColor: v.border },
        s.w && { width: s.w },
        variant === "outline" && shadow,
        full && { alignSelf: "stretch" },
        off && { opacity: 0.5 },
        style,
      ]}
    >
      {v.gradient ? <LinearGradient {...goldGradient} pointerEvents="none" style={styles.buttonGold} /> : null}
      {busy ? <ActivityIndicator size="small" color={fg} /> : Icon ? <Icon size={16} color={fg} /> : null}
      {children !== undefined && children !== null && children !== false ? (
        typeof children === "string" || typeof children === "number" || Array.isArray(children)
          ? <Text size={s.text || 14} weight={v.weight || 500} color={fg} numberOfLines={2} style={variant === "link" && { textDecorationLine: "underline" }}>{children}</Text>
          : children
      ) : null}
      {After ? <After size={16} color={fg} /> : null}
    </Pressable>
  );
}

/* ---------- small pieces ---------- */

const TONES = {
  gold: [gold[100], gold[800], gold[200]],
  bronze: [bronze[100], bronze[700], bronze[200]],
  amber: [amber[50], amber[800], amber[200]],
  green: [green[50], green[700], green[200]],
  red: [red[50], red[700], red[200]],
  gray: [slate[100], slate[600], slate[200]],
};
export function Pill({ status, label, tone }) {
  const [text, color] = STATUS[status] || [status, "gray"];
  const [bg, fg, border] = TONES[tone || color] || TONES.gray;
  // The outer row keeps it as wide as its text in a column and lets a row centre it, like the web's inline-flex.
  return (
    <View style={{ flexDirection: "row" }}>
      <View style={[styles.pill, { backgroundColor: bg, borderColor: border }]}>
        <Text size={12} weight={600} color={fg} numberOfLines={1}>{label || text}</Text>
      </View>
    </View>
  );
}

export function Stat({ label, value, hint, to, tone, style }) {
  const body = (
    <>
      <Text size={12} weight={500} color={slate[500]}>{label}</Text>
      <Text size={24} weight={700} color={tone === "alert" ? gold[700] : colors.text} style={{ marginTop: 4, lineHeight: 32 }}>{value}</Text>
      {hint ? <Text size={12} color={slate[500]} style={{ marginTop: 2 }}>{hint}</Text> : null}
    </>
  );
  // Boxes of one row are equally high.
  if (!to) return <View style={[styles.card, { flexGrow: 1, padding: 16 }, style]}>{body}</View>;
  return (
    <Pressable accessibilityRole="link" onPress={() => router.push(to)} style={({ pressed }) => [styles.card, { flexGrow: 1, padding: 16 }, pressed && { borderColor: gold[400] }, style]}>
      {body}
    </Pressable>
  );
}

/** Label and value rows on detail pages. A row is [label, value, strong]; empty ones are skipped. */
export function Facts({ rows }) {
  return (
    <View style={{ gap: 8 }}>
      {rows.filter((r) => r && r[1] !== undefined && r[1] !== null && r[1] !== "" && r[1] !== false).map(([label, value, strong]) => (
        <View key={label} style={{ flexDirection: "row", justifyContent: "space-between", gap: 16 }}>
          <Text size={14} color={slate[500]}>{label}</Text>
          <View style={{ flexShrink: 1, alignItems: "flex-end" }}>{asText(value, { size: 14, weight: strong ? 700 : 400, align: "right" })}</View>
        </View>
      ))}
    </View>
  );
}

/** Two or more boxes side by side (the web's grid-cols-2 at phone width). */
export function Grid({ columns = 2, gap = 12, children }) {
  const items = (Array.isArray(children) ? children.flat() : [children]).filter(Boolean);
  const rows = [];
  for (let i = 0; i < items.length; i += columns) rows.push(items.slice(i, i + columns));
  return (
    <View style={{ width: "100%", gap }}>
      {rows.map((row, r) => (
        <View key={r} style={{ flexDirection: "row", gap }}>
          {row.map((item, i) => <View key={i} style={{ flex: 1, minWidth: 0 }}>{item}</View>)}
          {row.length < columns ? Array.from({ length: columns - row.length }, (_, i) => <View key={`e${i}`} style={{ flex: 1 }} />) : null}
        </View>
      ))}
    </View>
  );
}

/* ---------- loading, empty, error ---------- */

export const Spinner = () => (
  <View style={{ alignItems: "center", paddingVertical: 64 }} accessibilityRole="progressbar" accessibilityLabel="Loading">
    <ActivityIndicator size="large" color={gold[500]} />
  </View>
);

export function Empty({ title = "Nothing here yet", children, icon: Icon = Inbox }) {
  return (
    <View style={{ alignItems: "center", gap: 8, paddingVertical: 48, paddingHorizontal: 16 }}>
      <Icon size={36} color={gold[300]} />
      <Text size={16} weight={600} color={slate[700]} align="center">{title}</Text>
      {children ? (typeof children === "string" ? <Text size={14} color={slate[500]} align="center">{children}</Text> : children) : null}
    </View>
  );
}

/** Shows the page once its data is there; until then the spinner or the reason it failed. */
export function Loaded({ query, children }) {
  if (query.data) return children(query.data);
  if (query.loading) return <Spinner />;
  return (
    <Card>
      <Empty title="This could not be loaded">
        <View style={{ alignItems: "center", gap: 12 }}>
          <Text size={14} color={slate[500]} align="center">{query.error}</Text>
          <Button variant="outline" onPress={query.reload}>Try again</Button>
        </View>
      </Empty>
    </Card>
  );
}

/* ---------- lists ---------- */

/**
 * columns: [{ title, cell: (row) => node, right, w }]. At phone width the web table scrolls
 * sideways inside its card; this does the same. `w` is the column width (default 140).
 */
/** The text a cell shows. */
const textOf = (node) => {
  if (isValidElement(node)) return [].concat(node.props.children).map(textOf).join("");
  return typeof node === "string" || typeof node === "number" ? String(node) : "";
};

/** About how wide a text is, in parts of its font size; never less than the app's bold font needs. */
const ems = (text) => [...text].reduce((n, ch) => n + (/[\s.,:ijlI]/.test(ch) ? 0.3 : /[frt]/.test(ch) ? 0.42 : /[mwMW%]/.test(ch) ? 1.05 : /[A-Z]/.test(ch) ? 0.78 : 0.68), 0);

const longestWord = (text) => Math.max(0, ...text.split(/\s+/).map(ems));

/**
 * columns: { title, cell, right, w }. A column of numbers (`right`) without `w` is as wide as its longest
 * value, like on the web, so an amount is never cut. Any other column has room for its longest word, so
 * a word is never split. The first column takes any spare width.
 */
export function Table({ columns, rows, rowKey = (r) => r._id, onRow, empty, rowStyle }) {
  const { fontScale } = useWindowDimensions();
  if (!rows.length) return empty || <Empty />;
  const room = (c, measure) => Math.ceil(34 + (fontScale || 1) * Math.max(ems(c.title) * 12, ...rows.map((r) => measure(textOf(c.cell(r))) * 14)));
  const widths = columns.map((c) => (c.right ? c.w || room(c, ems) : Math.max(c.w || 120, room(c, longestWord))));
  const width = (c, i) => [{ width: widths[i] }, i === 0 && { flexGrow: 1 }];
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1 }}>
      <View style={{ flexGrow: 1 }}>
        <View style={styles.thead}>
          {columns.map((c, i) => (
            <View key={i} style={[styles.cell, width(c, i), { paddingVertical: 10 }]}>
              <Text size={12} weight={700} color={slate[600]} align={c.right ? "right" : "left"} numberOfLines={1}>{c.title}</Text>
            </View>
          ))}
        </View>
        {rows.map((row, index) => {
          const cells = columns.map((c, i) => (
            <View key={i} style={[styles.cell, width(c, i), { alignItems: c.right ? "flex-end" : "flex-start" }]}>
              {asText(c.cell(row), { size: 14, color: slate[700], align: c.right ? "right" : "left" })}
            </View>
          ));
          const style = [styles.trow, index > 0 && styles.tline, rowStyle?.(row)];
          return onRow ? (
            <Pressable key={rowKey(row)} onPress={() => onRow(row)} style={({ pressed }) => [style, pressed && { backgroundColor: gold[50] }]}>{cells}</Pressable>
          ) : (
            <View key={rowKey(row)} style={style}>{cells}</View>
          );
        })}
      </View>
    </ScrollView>
  );
}

export function Pager({ data, onPage }) {
  if (!data || data.totalPages <= 1) return data?.total ? <Text size={12} color={slate[500]} style={{ paddingHorizontal: 16, paddingVertical: 12 }}>{count(data.total)} in total</Text> : null;
  const first = (data.page - 1) * data.limit + 1;
  return (
    <View style={styles.pager}>
      <Text size={12} color={slate[500]} style={{ flexShrink: 1 }}>{first} to {Math.min(data.total, data.page * data.limit)} of {count(data.total)}</Text>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button variant="outline" size="sm" icon={ChevronLeft} disabled={data.page <= 1} onPress={() => onPage(data.page - 1)}>Previous</Button>
        <Button variant="outline" size="sm" iconAfter={ChevronRight} disabled={data.page >= data.totalPages} onPress={() => onPage(data.page + 1)}>Next</Button>
      </View>
    </View>
  );
}

/** A card with filters on top, then the rows and the pager of a useQuery over a paged list. On a phone `renderCard` draws a row. */
export function ListCard({ query, columns, filters, onPage, onRow, empty, rowStyle, renderCard }) {
  const { width } = useWindowDimensions();
  const cards = renderCard && width < 768; // Tailwind's md
  return (
    <Card flush>
      {filters ? <View style={styles.filters}>{filters}</View> : null}
      <Loaded query={query}>
        {(data) => (
          <View style={query.loading && { opacity: 0.5 }}>
            {cards && data.items.length ? data.items.map((row) => (
              <Pressable key={row._id} disabled={!onRow} onPress={() => onRow(row)} style={({ pressed }) => [styles.listRow, pressed && { backgroundColor: gold[50] }, rowStyle?.(row)]}>
                {renderCard(row)}
              </Pressable>
            )) : <Table columns={columns} rows={data.items} onRow={onRow} empty={empty} rowStyle={rowStyle} />}
            <Pager data={data} onPage={onPage} />
          </View>
        )}
      </Loaded>
    </Card>
  );
}

export function Tabs({ value, onChange, tabs }) {
  return (
    <View style={styles.tabs}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 4 }} accessibilityRole="tablist">
        {tabs.map(([key, label, badge]) => {
          const on = value === key;
          return (
            <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange(key)} style={[styles.tab, on && { backgroundColor: colors.primary }]}>
              <Text size={14} weight={600} color={on ? "#FFFFFF" : slate[600]}>{label}</Text>
              {badge ? (
                <View style={[styles.tabBadge, { backgroundColor: on ? "rgba(255,255,255,0.25)" : gold[100] }]}>
                  <Text size={12} weight={600} color={on ? "#FFFFFF" : gold[800]}>{badge}</Text>
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/* ---------- forms ---------- */

/**
 * The browser's form checks of the web pages (required, min, max, minLength, pattern), run when a
 * <Form> is sent. The first field that fails is named in a message, as Chrome does in a bubble.
 */
const FormContext = createContext(null);
const FieldContext = createContext({ label: "" });
export const useFormContext = () => useContext(FormContext);

export function Form({ onSubmit, children, style }) {
  const checks = useRef(new Set());
  const send = useRef(onSubmit);
  useEffect(() => {
    send.current = onSubmit;
  });
  const register = useCallback((check) => {
    checks.current.add(check);
    return () => checks.current.delete(check);
  }, []);
  const submit = useCallback(() => {
    for (const check of checks.current) {
      const problem = check();
      if (problem) {
        toast.error(problem);
        return;
      }
    }
    send.current?.();
  }, []);
  const value = useMemo(() => ({ register, submit }), [register, submit]);
  return (
    <FormContext.Provider value={value}>
      <View style={[{ gap: 16 }, style]}>{children}</View>
    </FormContext.Provider>
  );
}

/** A field's own check. Values are text, as in the web inputs. */
export function useCheck({ value, required, min, max, minLength, pattern, title, disabled, kind }) {
  const form = useContext(FormContext);
  const { label } = useContext(FieldContext);
  const latest = useRef(null);
  const check = () => {
    if (disabled) return "";
    const name = label ? `${label}: ` : "";
    const text = value === null || value === undefined ? "" : String(value);
    if (required && !text.trim()) return `${name}${kind === "select" ? "Please select an item in the list." : "Please fill in this field."}`;
    if (!text) return "";
    if (kind === "number") {
      const n = Number(text);
      if (!Number.isFinite(n)) return `${name}Please enter a number.`;
      if (min !== undefined && min !== "" && n < Number(min)) return `${name}Value must be greater than or equal to ${min}.`;
      if (max !== undefined && max !== "" && n > Number(max)) return `${name}Value must be less than or equal to ${max}.`;
    }
    if (kind === "email" && !/^[^\s@]+@[^\s@]+$/.test(text)) return `${name}Please enter an email address.`;
    if (kind === "date" && min && text < min) return `${name}Value must be ${min} or later.`;
    if (kind === "date" && max && text > max) return `${name}Value must be ${max} or earlier.`;
    if (minLength && text.length < Number(minLength)) return `${name}Please lengthen this text to ${minLength} characters or more (you are currently using ${text.length} characters).`;
    if (pattern && !new RegExp(`^(?:${pattern})$`).test(text)) return `${name}${title ? `Please match the requested format: ${title}.` : "Please match the requested format."}`;
    return "";
  };
  useEffect(() => {
    latest.current = check;
  });
  useEffect(() => form?.register(() => latest.current?.() || ""), [form]);
}

/** `group` holds several controls of its own (uploaders, pickers); it is the same here. */
export function Field({ label, hint, required, style, children }) {
  return (
    <FieldContext.Provider value={{ label: label || "" }}>
      <View style={style}>
        {label ? (
          <Text size={12} weight={600} color={slate[600]} style={{ marginBottom: 4 }}>
            {label}
            {required ? <Text size={12} weight={600} color={red[600]}> *</Text> : null}
          </Text>
        ) : null}
        {children}
        {hint ? <Text size={12} color={slate[500]} style={{ marginTop: 4 }}>{hint}</Text> : null}
      </View>
    </FieldContext.Provider>
  );
}

const KEYBOARD = { email: "email-address", tel: "phone-pad", numeric: "number-pad", decimal: "decimal-pad" };

export function TextInput({ value, onChange, style, type, inputMode, required, minLength, pattern, title, disabled, autoFocus, placeholder, maxLength, multiline, rows, onSubmitEditing, accessibilityLabel, inputRef, secure }) {
  useCheck({ value, required, minLength, pattern, title, disabled, kind: type === "email" ? "email" : undefined });
  const [focus, setFocus] = useState(false);
  return (
    <RNTextInput
      ref={inputRef}
      value={value ?? ""}
      onChangeText={onChange}
      editable={!disabled}
      autoFocus={autoFocus}
      placeholder={placeholder}
      placeholderTextColor={slate[400]}
      maxLength={maxLength}
      multiline={multiline}
      numberOfLines={rows}
      secureTextEntry={secure || type === "password"}
      autoCapitalize={type === "email" || type === "password" ? "none" : "sentences"}
      autoComplete={type === "password" ? "password" : type === "email" ? "email" : undefined}
      keyboardType={KEYBOARD[inputMode] || KEYBOARD[type] || "default"}
      accessibilityLabel={accessibilityLabel}
      onSubmitEditing={onSubmitEditing}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      style={[styles.input, multiline && { minHeight: (rows || 3) * 22 + 16, textAlignVertical: "top" }, focus && styles.inputFocus, disabled && styles.inputOff, style]}
    />
  );
}

export const TextArea = ({ rows = 3, ...props }) => <TextInput multiline rows={rows} {...props} />;

/** Numbers are typed as text, like the web input; only digits, one point and a minus are kept. */
export function NumberInput({ value, onChange, prefix, suffix, min = "0", max, required, disabled, step, style, autoFocus, placeholder, accessibilityLabel }) {
  useCheck({ value, required, min, max, disabled, kind: "number" });
  const whole = step === "1";
  const clean = (text) => {
    let t = text.replace(whole ? /[^\d-]/g : /[^\d.-]/g, "");
    const [head, ...rest] = t.split(".");
    if (rest.length) t = `${head}.${rest.join("")}`;
    return t.replace(/(?!^)-/g, "");
  };
  const [focus, setFocus] = useState(false);
  return (
    <View style={[styles.input, styles.inputRow, focus && styles.inputFocus, disabled && styles.inputOff, style]}>
      {prefix ? <Text size={14} color={slate[500]} style={{ marginRight: 4 }}>{prefix}</Text> : null}
      <RNTextInput
        value={value === null || value === undefined ? "" : String(value)}
        onChangeText={(text) => onChange(clean(text))}
        editable={!disabled}
        autoFocus={autoFocus}
        placeholder={placeholder}
        placeholderTextColor={slate[400]}
        keyboardType={whole ? "number-pad" : "decimal-pad"}
        accessibilityLabel={accessibilityLabel}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        style={styles.inputBare}
      />
      {suffix ? <Text size={12} color={slate[500]} style={{ marginLeft: 4 }}>{suffix}</Text> : null}
    </View>
  );
}

/** The website's switch (components/ui/switch.jsx): 44x24 with a 20 px knob. */
export function Switch({ value, onValueChange, disabled, on = gold[500], accessibilityLabel }) {
  const [x] = useState(() => new Animated.Value(value ? 1 : 0));
  useEffect(() => {
    const move = Animated.timing(x, { toValue: value ? 1 : 0, duration: 150, useNativeDriver: true });
    move.start();
    return () => move.stop();
  }, [value, x]);
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: Boolean(value), disabled: Boolean(disabled) }}
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      hitSlop={10}
      onPress={() => onValueChange(!value)}
      style={[styles.switch, { backgroundColor: value ? on : colors.input }, disabled && { opacity: 0.5 }]}
    >
      <Animated.View style={[styles.knob, { transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [0, 20] }) }] }]} />
    </Pressable>
  );
}

export function Toggle({ checked, onChange, label, hint, disabled }) {
  return (
    <Pressable disabled={disabled} onPress={() => onChange(!checked)} style={styles.toggle} accessibilityRole="switch" accessibilityState={{ checked: Boolean(checked), disabled }} accessibilityLabel={label}>
      {label ? (
        <View style={{ flex: 1 }}>
          <Text size={14} weight={500} color={slate[800]}>{label}</Text>
          {hint ? <Text size={12} color={slate[500]}>{hint}</Text> : null}
        </View>
      ) : null}
      <Switch value={Boolean(checked)} onValueChange={onChange} disabled={disabled} accessibilityLabel={label} />
    </Pressable>
  );
}

/** Waits until typing stops before searching. */
export function SearchBox({ value, onChange, placeholder = "Search", style, right }) {
  const [text, setText] = useState(value || "");
  const sent = useRef(value || "");
  const send = useRef(onChange);
  useEffect(() => {
    send.current = onChange;
  });
  useEffect(() => {
    if ((value || "") !== sent.current) {
      sent.current = value || "";
      setText(value || "");
    }
  }, [value]);
  useEffect(() => {
    if (text.trim() === sent.current) return undefined;
    const timer = setTimeout(() => {
      sent.current = text.trim();
      send.current(text.trim());
    }, 350);
    return () => clearTimeout(timer);
  }, [text]);
  return (
    <View style={[{ flexDirection: "row", gap: 8, width: "100%" }, style]}>
      <View style={[styles.input, styles.inputRow, { flex: 1 }]}>
        <Search size={16} color={slate[400]} />
        <RNTextInput value={text} onChangeText={setText} placeholder={placeholder} placeholderTextColor={slate[400]} accessibilityLabel={placeholder} returnKeyType="search" style={[styles.inputBare, { marginLeft: 8 }]} />
        {text ? (
          <Pressable accessibilityLabel="Clear" onPress={() => setText("")} hitSlop={8}>
            <X size={16} color={slate[400]} />
          </Pressable>
        ) : null}
      </View>
      {right}
    </View>
  );
}

/* ---------- windows ---------- */

/** A centred window over the page. Android's back button closes it first. */
export function Modal({ open, onClose, title, subtitle, children, footer, wide = false }) {
  return (
    <RNModal visible={Boolean(open)} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
        <View style={[styles.dialog, { maxWidth: wide ? 768 : 512 }]}>
          <View style={styles.dialogHead}>
            <Text size={18} weight={600} style={{ lineHeight: 18, paddingRight: 32 }}>{title}</Text>
            {subtitle ? <Text size={14} color={slate[500]} style={{ marginTop: 4 }}>{subtitle}</Text> : null}
            <Pressable accessibilityLabel="Close" onPress={onClose} hitSlop={10} style={styles.dialogClose}>
              <X size={18} color={slate[500]} />
            </Pressable>
          </View>
          <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 16 }} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          {footer ? <View style={styles.dialogFoot}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </RNModal>
  );
}

/** A form in a window. `onSave` returns false to keep it open. */
export function FormModal({ open, onClose, title, subtitle, onSave, saveLabel = "Save", wide, busy, danger, children }) {
  return (
    <Modal open={open} onClose={onClose} title={title} subtitle={subtitle} wide={wide}>
      <Form onSubmit={onSave}>
        {children}
        <View style={styles.formButtons}>
          <Button variant="outline" onPress={onClose}>Cancel</Button>
          <Button submit variant={danger ? "destructive" : "default"} busy={busy}>{saveLabel}</Button>
        </View>
      </Form>
    </Modal>
  );
}

/**
 * A button that asks first. With `ask`, a line of text is collected and passed to `onConfirm`.
 * ask: { label, required, placeholder }
 */
export function ConfirmButton({ title, body, ask, confirmLabel, onConfirm, done, danger, children, variant, ...button }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const confirm = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onConfirm(text.trim());
      if (done) toast.success(done);
      setOpen(false);
    } catch (err) {
      toast.error(err.message || "Something went wrong");
    } finally {
      setBusy(false);
    }
  };
  const look = variant || (danger ? "destructive" : "default");
  return (
    <>
      <Button {...button} variant={look} color={danger && variant ? red[700] : undefined} onPress={() => { setText(""); setOpen(true); }}>{children}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={title}>
        <Form onSubmit={confirm}>
          {body ? (typeof body === "string" ? <Text size={14} color={slate[600]}>{body}</Text> : body) : null}
          {ask ? (
            <Field label={ask.label} required={ask.required}>
              <TextArea rows={2} value={text} onChange={setText} required={ask.required} placeholder={ask.placeholder} maxLength={300} autoFocus />
            </Field>
          ) : null}
          <View style={styles.formButtons}>
            <Button variant="outline" onPress={() => setOpen(false)}>Go back</Button>
            <Button submit variant={danger ? "destructive" : "default"} busy={busy}>{confirmLabel || children}</Button>
          </View>
        </Form>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  back: { padding: 8, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: "#FFFFFF" },
  head: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10 },
  actions: { flexShrink: 1, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  card: { backgroundColor: colors.card, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, ...shadow, overflow: "hidden" },
  cardHead: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8, paddingHorizontal: 16, paddingTop: 16 },
  button: { flexDirection: "row", alignItems: "center", justifyContent: "center", borderRadius: radius.md, borderWidth: 1 },
  buttonGold: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, borderRadius: radius.md - 1 },
  pill: { borderWidth: 1, borderRadius: radius.full, paddingHorizontal: 8, paddingVertical: 2 },
  switch: { width: 44, height: 24, borderRadius: radius.full, padding: 2 },
  knob: { width: 20, height: 20, borderRadius: radius.full, backgroundColor: "#FAF8F3" },
  thead: { flexDirection: "row", backgroundColor: "#FCF9F1", borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.border },
  cell: { paddingHorizontal: 16, paddingVertical: 12, justifyContent: "center" },
  trow: { flexDirection: "row" },
  tline: { borderTopWidth: 1, borderTopColor: colors.border },
  pager: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.border },
  listRow: { borderTopWidth: 1, borderTopColor: colors.border, padding: 12 },
  filters: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", gap: 10, paddingHorizontal: 12, paddingBottom: 12, paddingTop: 4 },
  tabs: { borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: "#FFFFFF", padding: 4 },
  tab: { flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.lg },
  tabBadge: { marginLeft: 6, borderRadius: radius.full, paddingHorizontal: 6 },
  input: { borderWidth: 1, borderColor: colors.input, backgroundColor: "#FFFFFF", borderRadius: radius.lg, paddingHorizontal: 12, paddingVertical: 8, fontSize: 14, color: slate[900], fontFamily: "Poppins_400Regular", minHeight: 38 },
  inputRow: { flexDirection: "row", alignItems: "center", paddingVertical: 0 },
  inputBare: { flex: 1, fontSize: 14, color: slate[900], fontFamily: "Poppins_400Regular", paddingVertical: 8, minHeight: 36 },
  inputFocus: { borderColor: gold[400], borderWidth: 2, paddingHorizontal: 11 },
  inputOff: { backgroundColor: slate[50], color: slate[500] },
  toggle: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 16, paddingVertical: 4 },
  overlay: { flex: 1, backgroundColor: colors.overlay, justifyContent: "center", alignItems: "center", padding: 16 },
  dialog: { width: "100%", maxHeight: "90%", backgroundColor: "#FFFFFF", borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: "hidden" },
  dialogHead: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: colors.border },
  dialogClose: { position: "absolute", right: 16, top: 18, padding: 2, opacity: 0.7 },
  dialogFoot: { flexDirection: "row", justifyContent: "flex-end", gap: 8, paddingHorizontal: 20, paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.border },
  formButtons: { flexDirection: "row", justifyContent: "flex-end", gap: 8, paddingTop: 8 },
});

export const ui = styles;
