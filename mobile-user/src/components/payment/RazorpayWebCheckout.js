// Razorpay Checkout in a WebView, for builds without the native SDK (Expo Go). It runs the same
// checkout.js as the web app (utils/razorpay.js initRazorpayPayment): the same options, success
// handler, modal dismiss and payment.failed events. Mounted once in the root layout.
//
// openWebCheckout(options) shows it and resolves with the checkout's success data
// ({razorpay_payment_id, razorpay_order_id, razorpay_signature}), or rejects with
// {webCheckout: true, cancelled, description}. With retry on, a failed attempt keeps the checkout
// open for another try, as the native SDK does; closing it after a failure reports that failure.
import { X } from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Linking, Modal, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import Text from "../ui/Text";

let current = null; // { options, resolve, reject }
const listeners = new Set();
const emit = () => listeners.forEach((listener) => listener(current));

// Hosts mounted inside another modal (the wallet's Add Money dialog) must show the checkout
// themselves: iOS can't present a second modal from the root while that one is up. The most
// recently mounted host shows it.
const hostStack = [];
let lastHostId = 0;

export function openWebCheckout(options) {
  return new Promise((resolve, reject) => {
    // One checkout at a time: an earlier one still open counts as closed by the user.
    if (current) current.reject({ webCheckout: true, cancelled: true });
    current = { options, resolve, reject };
    emit();
  });
}

function settle(result) {
  const request = current;
  if (!request) return;
  current = null;
  emit();
  if (result.type === "success") request.resolve(result.data);
  else request.reject({ webCheckout: true, cancelled: !!result.cancelled, description: result.description });
}

function checkoutHtml(options) {
  // JSON inside <script>: escape "<" so no value can end the script tag.
  const json = JSON.stringify({
    ...options,
    // Lets Android list the installed UPI apps inside a WebView, as a phone browser does.
    webview_intent: true,
  }).replace(/</g, "\\u003c");
  return `<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover">
<style>html, body { margin: 0; background: transparent; }</style>
</head>
<body>
<script>
  function send(message) { window.ReactNativeWebView.postMessage(JSON.stringify(message)); }
  var lastError = null;
  function start() {
    var options = ${json};
    options.handler = function (response) { send({ type: "success", data: response }); };
    options.modal = {
      escape: true,
      animation: true,
      ondismiss: function () { send({ type: "dismiss" }); }
    };
    var rzp = new Razorpay(options);
    rzp.on("payment.failed", function (response) {
      send({ type: "failed", error: (response && response.error) || { description: "Payment failed. Please try again." } });
    });
    rzp.on("payment.method_selection_failed", function (response) {
      send({ type: "failed", error: (response && response.error) || { description: "Please select another payment method." } });
    });
    rzp.open();
    send({ type: "opened" });
  }
  var attemptsLeft = 3;
  function load() {
    var script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = start;
    script.onerror = function () {
      document.body.removeChild(script);
      attemptsLeft -= 1;
      if (attemptsLeft > 0) setTimeout(load, 1000);
      else send({ type: "loadError" });
    };
    document.body.appendChild(script);
  }
  load();
</script>
</body>
</html>`;
}

// UPI and wallet apps are opened with their own schemes (upi://, phonepe://, ...). Android pages
// use intent:// links: rebuild the app's scheme URL, or fall back to the given web page.
function externalUrl(url) {
  const intent = url.match(/^intent:\/\/([^#]*)#Intent;(.*)end/i);
  if (!intent) return url;
  const params = {};
  intent[2].split(";").forEach((pair) => {
    const i = pair.indexOf("=");
    if (i > 0) params[pair.slice(0, i)] = pair.slice(i + 1);
  });
  if (params.scheme) return `${params.scheme}://${intent[1]}`;
  if (params["S.browser_fallback_url"]) return decodeURIComponent(params["S.browser_fallback_url"]);
  return null;
}

function stayInWebView(request) {
  const url = request?.url || "";
  if (/^(https?|about|data|blob|javascript):/i.test(url)) return true;
  const target = externalUrl(url);
  if (target) Linking.openURL(target).catch(() => {});
  return false;
}

export function RazorpayWebCheckoutHost() {
  const insets = useSafeAreaInsets();
  const [hostId] = useState(() => {
    lastHostId += 1;
    return lastHostId;
  });
  const [isTopHost, setIsTopHost] = useState(false);
  const [request, setRequest] = useState(current);
  const [opened, setOpened] = useState(false);
  // A bank or wallet page the checkout opens in a new window (window.open).
  const [popupUrl, setPopupUrl] = useState(null);
  const lastErrorRef = useRef(null);

  const requestRef = useRef(current);

  useEffect(() => {
    const listener = (next) => {
      // Reset only for a new checkout; hosts mounting or unmounting also notify.
      if (next !== requestRef.current) {
        requestRef.current = next;
        setRequest(next);
        setOpened(false);
        setPopupUrl(null);
        lastErrorRef.current = null;
      }
      setIsTopHost(hostStack[hostStack.length - 1] === hostId);
    };
    hostStack.push(hostId);
    listeners.add(listener);
    emit();
    return () => {
      listeners.delete(listener);
      hostStack.splice(hostStack.indexOf(hostId), 1);
      emit();
    };
  }, [hostId]);

  const close = () => {
    const error = lastErrorRef.current;
    settle(error ? { type: "failed", description: error.description } : { type: "dismiss", cancelled: true });
  };

  // Android back: leave the bank page first, then the checkout.
  const onBack = () => {
    if (popupUrl) setPopupUrl(null);
    else close();
  };

  // Stable sources: a new source object would make the WebView load the page again.
  const source = useMemo(
    () => (request ? { html: checkoutHtml(request.options), baseUrl: "https://checkout.razorpay.com/" } : null),
    [request],
  );
  const popupSource = useMemo(() => (popupUrl ? { uri: popupUrl } : null), [popupUrl]);

  const onMessage = (event) => {
    let message = null;
    try {
      message = JSON.parse(event.nativeEvent.data);
    } catch {
      return;
    }
    if (message?.type === "opened") setOpened(true);
    else if (message?.type === "failed") lastErrorRef.current = message.error || {};
    else if (message?.type === "success") settle({ type: "success", data: message.data });
    else if (message?.type === "dismiss") close();
    else if (message?.type === "loadError") {
      settle({
        type: "failed",
        description: "Failed to load Razorpay payment gateway. Please check your internet connection.",
      });
    }
  };

  if (!request || !isTopHost) return null;

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onBack}>
      <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <WebView
          source={source}
          originWhitelist={["*"]}
          onMessage={onMessage}
          onShouldStartLoadWithRequest={stayInWebView}
          onOpenWindow={(event) => setPopupUrl(event.nativeEvent.targetUrl)}
          setSupportMultipleWindows
          javaScriptCanOpenWindowsAutomatically
          javaScriptEnabled
          domStorageEnabled
          thirdPartyCookiesEnabled
          sharedCookiesEnabled
          // The logo may come from the local backend over http (development).
          mixedContentMode="compatibility"
          style={styles.transparent}
          containerStyle={styles.transparent}
        />
        {!opened ? (
          <View style={styles.loading} pointerEvents="none">
            <ActivityIndicator size="large" color="#ffffff" />
          </View>
        ) : null}
        {popupUrl ? (
          <View style={[StyleSheet.absoluteFill, styles.popup, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
            <View style={styles.popupBar}>
              <Text style={styles.popupTitle}>Secure payment</Text>
              <Pressable accessibilityLabel="Close" hitSlop={10} onPress={() => setPopupUrl(null)} style={styles.popupClose}>
                <X size={20} color="#111827" />
              </Pressable>
            </View>
            <WebView
              source={popupSource}
              originWhitelist={["*"]}
              onShouldStartLoadWithRequest={stayInWebView}
              javaScriptEnabled
              domStorageEnabled
              thirdPartyCookiesEnabled
              sharedCookiesEnabled
              style={styles.flex}
            />
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)" },
  transparent: { flex: 1, backgroundColor: "transparent" },
  flex: { flex: 1 },
  loading: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  popup: { backgroundColor: "#ffffff" },
  popupBar: {
    height: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
  },
  popupTitle: { fontSize: 16, lineHeight: 24, fontWeight: "600", color: "#111827" },
  popupClose: { padding: 4 },
});
