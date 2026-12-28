// CMS HTML (dangerouslySetInnerHTML) rendered natively, as the live delivery legal pages show it.
// The web block is `prose prose-sm prose-orange max-w-none text-gray-700`, but the Frontend has no
// @tailwindcss/typography, so the prose classes do nothing: the HTML gets Tailwind's preflight reset
// (no margins, headings at body size and weight, no list markers, links in the text colour with no
// underline, strong = bolder) in the inherited 16 px / 1.5 Poppins. deliveryTheme.css makes h1-h4
// Sora (400 -> the loaded 600 face, letter-spacing .01em). Light only.
import { memo, useMemo } from "react";
import { Linking, Platform } from "react-native";
import RenderHtml, { defaultSystemFonts } from "react-native-render-html";
import { openLink } from "../../navigation/links";
import { FONT_NAMES, poppinsByWeight, tw } from "../../theme/tokens";

const SYSTEM_FONTS = [...defaultSystemFonts, ...FONT_NAMES];

// react-native-render-html 6.3.4 declares these as function-component defaultProps,
// which React 19 ignores, so they are passed explicitly.
const ENGINE_DEFAULTS = {
  htmlParserOptions: { decodeEntities: true },
  emSize: 16,
  ignoredDomTags: [],
  ignoredStyles: [],
  // Browser defaults are reset by Tailwind preflight; the few it keeps are listed in TAGS_STYLES.
  enableUserAgentStyles: false,
  enableCSSInlineProcessing: true,
  customHTMLElementModels: {},
  fallbackFonts: {
    "sans-serif": Platform.select({ ios: "system", default: "sans-serif" }),
    monospace: Platform.select({ ios: "Menlo", default: "monospace" }),
    serif: Platform.select({ ios: "Times New Roman", default: "serif" }),
  },
  systemFonts: SYSTEM_FONTS,
};

// Web <a> inside the content: app paths navigate, everything else (http, mailto:, tel:) opens outside.
function onLinkPress(href) {
  if (!href) return;
  if (/^[a-z][a-z0-9+.-]*:/i.test(href) && !/^https?:/i.test(href)) {
    Linking.openURL(href).catch(() => {});
    return;
  }
  openLink(href);
}

const RESET = { marginTop: 0, marginBottom: 0, paddingLeft: 0 };
const BODY_FONT = poppinsByWeight["400"];
const BOLD_FONT = poppinsByWeight["700"];
// h1-h4: font-size/weight inherit (preflight) in Sora (theme).
const HEADING = { ...RESET, fontSize: 16, lineHeight: 24, fontFamily: "Sora_600SemiBold", letterSpacing: 0.16, fontWeight: "normal" };
const PLAIN = { ...RESET, fontSize: 16, lineHeight: 24, fontFamily: BODY_FONT, fontWeight: "normal" };

// text-gray-700, body 16 px / line-height 1.5 (:root).
const BASE_STYLE = { fontSize: 16, lineHeight: 24, color: tw.gray700, fontFamily: BODY_FONT };
const TAGS_STYLES = {
  p: RESET,
  div: RESET,
  h1: HEADING,
  h2: HEADING,
  h3: HEADING,
  h4: HEADING,
  h5: PLAIN,
  h6: PLAIN,
  strong: { fontFamily: BOLD_FONT, fontWeight: "normal" },
  b: { fontFamily: BOLD_FONT, fontWeight: "normal" },
  // No slanted font file on the website and font-synthesis: none, so <em> is upright there.
  em: { fontStyle: "normal" },
  i: { fontStyle: "normal" },
  u: { textDecorationLine: "underline" },
  s: { textDecorationLine: "line-through" },
  del: { textDecorationLine: "line-through" },
  code: { fontFamily: Platform.select({ ios: "Menlo", default: "monospace" }) },
  pre: { ...RESET, fontFamily: Platform.select({ ios: "Menlo", default: "monospace" }) },
  a: { color: tw.gray700, textDecorationLine: "none" },
  ul: { ...RESET, listStyleType: "none" },
  ol: { ...RESET, listStyleType: "none" },
  li: RESET,
  blockquote: RESET,
  // hr: height 0 with a 1 px top border in the theme border colour (* { border-color: var(--border) }).
  hr: { ...RESET, height: 1, backgroundColor: "#ECE5D3" },
  img: RESET,
};

// The admin's editor writes a heading as <span class="bg-amber-100/50 px-2 py-0.5 rounded-md inline-block">
// (a soft yellow label). Text inside text can't have padding or round corners, so it becomes its own box.
const CLASSES_STYLES = {
  "inline-block": { alignSelf: "flex-start" },
  "px-2": { paddingLeft: 8, paddingRight: 8 },
  "py-0.5": { paddingTop: 2, paddingBottom: 2 },
  "py-1": { paddingTop: 4, paddingBottom: 4 },
  "rounded-md": { borderRadius: 8 },
  "bg-amber-100/70": { backgroundColor: "rgba(254,243,198,0.7)" },
  "bg-amber-100/50": { backgroundColor: "rgba(254,243,198,0.5)" },
  "bg-amber-100/30": { backgroundColor: "rgba(254,243,198,0.3)" },
};
const DOM_VISITORS = {
  onElement(element) {
    if (element.name === "span" && /(^|\s)inline-block(\s|$)/.test(element.attribs?.class || "")) element.name = "div";
  },
};
// <p><br></p> is one empty line on the website; as a line break it would be taller here.
const oneLineGaps = (html) => String(html || "").replace(/<p>\s*<br\s*\/?>\s*<\/p>/gi, "<p>\u200B</p>");

function HtmlContent({ html, width }) {
  const renderersProps = useMemo(
    () => ({
      a: { onPress: (_event, href) => onLinkPress(href) },
      img: { enableExperimentalPercentWidth: false },
    }),
    [],
  );

  const source = useMemo(() => ({ html: oneLineGaps(html) }), [html]);

  return (
    <RenderHtml
      {...ENGINE_DEFAULTS}
      contentWidth={width}
      source={source}
      baseStyle={BASE_STYLE}
      tagsStyles={TAGS_STYLES}
      classesStyles={CLASSES_STYLES}
      domVisitors={DOM_VISITORS}
      renderersProps={renderersProps}
      defaultTextProps={{ selectable: false, allowFontScaling: true }}
    />
  );
}

export default memo(HtmlContent);
