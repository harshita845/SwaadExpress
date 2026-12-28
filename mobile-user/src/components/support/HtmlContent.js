// CMS HTML (dangerouslySetInnerHTML) rendered natively, as the website's legal pages show it.
// The web wraps it in `prose ...`, but the Tailwind typography plugin is not installed there, so those
// classes do nothing: headings have the size and weight of the text, no margins, lists without markers
// or indent, links like the surrounding text.
import { memo, useMemo } from "react";
import { Linking, Platform } from "react-native";
import RenderHtml, { defaultSystemFonts } from "react-native-render-html";
import { openLink } from "../../navigation/links";
import { useTheme } from "../../theme/ThemeContext";
import { brand, fontFamilyByWeight } from "../../theme/tokens";

const POPPINS = Object.values(fontFamilyByWeight).filter((v, i, a) => a.indexOf(v) === i);
const SYSTEM_FONTS = [...defaultSystemFonts, ...POPPINS];

// react-native-render-html 6.3.4 declares these as function-component defaultProps,
// which React 19 ignores, so they are passed explicitly.
const ENGINE_DEFAULTS = {
  htmlParserOptions: { decodeEntities: true },
  emSize: 16,
  ignoredDomTags: [],
  ignoredStyles: [],
  enableUserAgentStyles: true,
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

const REGULAR = { fontFamily: fontFamilyByWeight["400"], fontWeight: "normal" };
const BOLD = { fontFamily: fontFamilyByWeight["700"], fontWeight: "normal" };
const RESET = { marginTop: 0, marginBottom: 0, paddingLeft: 0 };
const HEADING = { ...RESET, ...REGULAR, fontSize: 16, lineHeight: 24 };
const LIST = { ...RESET, listStyleType: "none" };

// The admin's editor writes a heading as <span class="bg-amber-100/50 px-2 py-0.5 rounded-md inline-block">
// (a soft yellow label). Text inside text can't have padding or round corners, so it becomes its own box.
const CLASSES_STYLES = {
  "inline-block": { alignSelf: "flex-start" },
  "px-2": { paddingLeft: 8, paddingRight: 8 },
  "py-0.5": { paddingTop: 2, paddingBottom: 2 },
  "py-1": { paddingTop: 4, paddingBottom: 4 },
  "rounded-md": { borderRadius: 8 },
  "bg-amber-100/70": { backgroundColor: "rgba(254,243,198,0.7)", color: brand.plumText },
  "bg-amber-100/50": { backgroundColor: "rgba(254,243,198,0.5)", color: brand.plumText },
  "bg-amber-100/30": { backgroundColor: "rgba(254,243,198,0.3)", color: brand.plumText },
};
const DOM_VISITORS = {
  onElement(element) {
    if (element.name === "span" && /(^|\s)inline-block(\s|$)/.test(element.attribs?.class || "")) element.name = "div";
  },
};
// <p><br></p> is one empty line on the website; as a line break it would be taller here.
const oneLineGaps = (html) => String(html || "").replace(/<p>\s*<br\s*\/?>\s*<\/p>/gi, "<p>\u200B</p>");

function HtmlContent({ html, width }) {
  const { colors } = useTheme();
  const text = colors.foreground;
  const styles = useMemo(
    () => ({
      baseStyle: { ...REGULAR, fontSize: 16, lineHeight: 24, color: text },
      tagsStyles: {
        p: RESET,
        div: RESET,
        h1: HEADING,
        h2: HEADING,
        h3: HEADING,
        h4: HEADING,
        h5: HEADING,
        h6: HEADING,
        strong: BOLD,
        b: BOLD,
        // No slanted font file on the website and font-synthesis: none, so <em> is upright there.
        em: { fontStyle: "normal" },
        i: { fontStyle: "normal" },
        a: { color: text, textDecorationLine: "none" },
        ul: LIST,
        ol: LIST,
        li: RESET,
        blockquote: { ...RESET, marginLeft: 0, marginRight: 0 },
        hr: { ...RESET, height: 1, backgroundColor: colors.border },
        img: RESET,
      },
    }),
    [text, colors.border],
  );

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
      baseStyle={styles.baseStyle}
      tagsStyles={styles.tagsStyles}
      classesStyles={CLASSES_STYLES}
      domVisitors={DOM_VISITORS}
      renderersProps={renderersProps}
      defaultTextProps={{ selectable: false, allowFontScaling: true }}
    />
  );
}

export default memo(HtmlContent);
