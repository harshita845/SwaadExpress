// CMS HTML (dangerouslySetInnerHTML) rendered natively, as the restaurant legal pages show it.
// The web wraps it in `prose prose-sm max-w-none text-sm text-gray-700 leading-relaxed`, but the
// Tailwind typography plugin is not installed there, so `prose` adds nothing and the HTML renders
// with Tailwind's preflight reset: headings at the body size and weight, no margins on p/h*/ul,
// lists without markers or indent, links like the surrounding text. Light only.
import { memo, useMemo } from "react";
import { Linking, Platform } from "react-native";
import RenderHtml, { defaultSystemFonts } from "react-native-render-html";
import { openLink } from "../../navigation/links";
import { fontFamilyByWeight, tw } from "../../theme/tokens";

const POPPINS = Object.values(fontFamilyByWeight).filter((v, i, a) => a.indexOf(v) === i);
const SYSTEM_FONTS = [...defaultSystemFonts, ...POPPINS];

// react-native-render-html 6.3.4 declares these as function-component defaultProps,
// which React 19 ignores, so they are passed explicitly.
const ENGINE_DEFAULTS = {
  htmlParserOptions: { decodeEntities: true },
  emSize: 14,
  ignoredDomTags: [],
  ignoredStyles: [],
  classesStyles: {},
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

// text-sm (14px) with leading-relaxed (1.625).
const BASE_STYLE = { fontSize: 14, lineHeight: 22.75, color: tw.gray700, fontFamily: fontFamilyByWeight["400"] };
const RESET = { marginTop: 0, marginBottom: 0 };
// h1-h6 { font-size: inherit; font-weight: inherit; margin: 0 }
const HEADING = { ...RESET, fontSize: 14, lineHeight: 22.75, fontFamily: fontFamilyByWeight["400"], fontWeight: "normal" };
// b, strong { font-weight: bolder }
const BOLD = { fontFamily: fontFamilyByWeight["700"], fontWeight: "normal" };
const LIST = { ...RESET, paddingLeft: 0, listStyleType: "none" };
const TAGS_STYLES = {
  p: RESET,
  h1: HEADING,
  h2: HEADING,
  h3: HEADING,
  h4: HEADING,
  h5: HEADING,
  h6: HEADING,
  strong: BOLD,
  b: BOLD,
  // a { color: inherit; text-decoration: inherit }
  a: { color: tw.gray700, textDecorationLine: "none" },
  ul: LIST,
  ol: LIST,
  li: RESET,
  blockquote: { ...RESET, marginLeft: 0, marginRight: 0 },
  // hr { height: 0; border-top-width: 1px } with the global border colour (--border)
  hr: { ...RESET, height: 1, backgroundColor: "#ECE5D3" },
  img: RESET,
  // No italic Poppins face on the web and font-synthesis: none, so emphasis stays upright.
  em: { fontStyle: "normal" },
  i: { fontStyle: "normal" },
};

function HtmlContent({ html, width }) {
  const renderersProps = useMemo(
    () => ({
      a: { onPress: (_event, href) => onLinkPress(href) },
      img: { enableExperimentalPercentWidth: false },
    }),
    [],
  );

  const source = useMemo(() => ({ html: String(html || "") }), [html]);

  return (
    <RenderHtml
      {...ENGINE_DEFAULTS}
      contentWidth={width}
      source={source}
      baseStyle={BASE_STYLE}
      tagsStyles={TAGS_STYLES}
      renderersProps={renderersProps}
      defaultTextProps={{ selectable: false, allowFontScaling: true }}
    />
  );
}

export default memo(HtmlContent);
