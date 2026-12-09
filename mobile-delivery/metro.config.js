// TEMPORARY (web preview for UI comparison) -- only active when SX_WEB_STUBS is set. Remove when done.
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
const STUBS = process.env.SX_WEB_STUBS;
if (STUBS) {
  const map = {
    "expo-secure-store": "secure-store.js",
    "react-native-maps": "maps.js",
    "react-native-razorpay": "razorpay.js",
    "expo-notifications": "notifications.js",
  };
  config.watchFolders = [...(config.watchFolders || []), STUBS];
  config.resolver.nodeModulesPaths = [path.join(__dirname, "node_modules")];
  config.resolver.resolveRequest = (context, moduleName, platform) => {
    if (platform === "web" && map[moduleName]) {
      return { type: "sourceFile", filePath: path.join(STUBS, map[moduleName]) };
    }
    return context.resolveRequest(context, moduleName, platform);
  };
}
module.exports = config;
