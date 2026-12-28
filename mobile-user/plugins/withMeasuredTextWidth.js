// Config plugin: labels keep their last word on Android 15 and newer.
// Apps for Android 15+ also count the ink of the letters (the tail of a "y") when Android breaks a line, but
// React Native measures labels without it. The box is then a pixel too narrow and the last word drops into a
// second line that nobody sees ("Trips history" shows only "Trips"). This switches that rule off for all texts.
const { AndroidConfig, withAndroidStyles } = require("expo/config-plugins");

const { assignStylesValue, getAppThemeGroup } = AndroidConfig.Styles;
const TEXT_STYLE = "AppTextView";

module.exports = function withMeasuredTextWidth(config) {
  return withAndroidStyles(config, (cfg) => {
    cfg.modResults = assignStylesValue(cfg.modResults, {
      add: true,
      parent: getAppThemeGroup(),
      name: "android:textViewStyle",
      value: `@style/${TEXT_STYLE}`,
    });
    cfg.modResults = assignStylesValue(cfg.modResults, {
      add: true,
      parent: { name: TEXT_STYLE, parent: "Widget.AppCompat.TextView" },
      name: "android:useBoundsForWidth",
      targetApi: "35",
      value: "false",
    });
    return cfg;
  });
};
