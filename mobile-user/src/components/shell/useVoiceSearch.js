// Port of hooks/useVoiceSearch.js. The Web Speech API becomes expo-speech-recognition:
// one final result in en-IN, then stop. Error toasts keep the web wording.
import { requireOptionalNativeModule } from "expo";
import { useCallback, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import { toast } from "../ui/Toast";
import useLatest from "../../hooks/useLatest";

// expo-speech-recognition is native code that Expo Go doesn't include: importing the package there
// throws, and since Home and Search use this hook, that crashed the app on start. Load it only when
// its native module is in the build (the web uses the browser's speech API); otherwise
// startListening reports that voice search isn't supported.
const speech =
  Platform.OS === "web" || requireOptionalNativeModule("ExpoSpeechRecognition")
    ? require("expo-speech-recognition")
    : null;
const ExpoSpeechRecognitionModule = speech?.ExpoSpeechRecognitionModule ?? null;
const useSpeechRecognitionEvent = speech?.useSpeechRecognitionEvent ?? (() => {});

/**
 * onResult(transcript): the final recognized text.
 * onUnavailable(): called instead of an error toast when this build has no speech recognizer
 * (Expo Go has no speech module); callers open their search field, whose keyboard has a
 * dictation mic.
 */
export function useVoiceSearch(onResult, { onUnavailable } = {}) {
  const [isListening, setIsListening] = useState(false);
  // Only react to events from a session this hook started (another screen may own the recognizer).
  const activeRef = useRef(false);
  const onResultRef = useLatest(onResult);
  const onUnavailableRef = useLatest(onUnavailable);

  const stopListening = useCallback(() => {
    if (!activeRef.current) return;
    try {
      ExpoSpeechRecognitionModule?.stop();
    } catch (e) {
      console.warn("Speech recognition stop error:", e);
    }
    setIsListening(false);
  }, []);

  useSpeechRecognitionEvent("start", () => {
    if (activeRef.current) setIsListening(true);
  });

  useSpeechRecognitionEvent("result", (event) => {
    if (!activeRef.current || !event?.isFinal) return;
    const transcript = event.results?.[0]?.transcript;
    if (transcript) onResultRef.current?.(transcript);
    stopListening();
  });

  useSpeechRecognitionEvent("error", (event) => {
    if (!activeRef.current) return;
    const errorType = event?.error;
    console.warn("Speech recognition error:", errorType);
    if (errorType === "not-allowed") {
      toast.error("Microphone access denied. Please allow permission.");
    } else if (errorType === "no-speech" || errorType === "speech-timeout") {
      toast.error("No speech detected. Try again.");
    } else if (errorType === "network") {
      toast.error("Voice search requires an active internet connection.");
    } else if (errorType !== "aborted") {
      toast.error(`Voice search error: ${errorType}`);
    }
    stopListening();
  });

  useSpeechRecognitionEvent("end", () => {
    if (!activeRef.current) return;
    activeRef.current = false;
    setIsListening(false);
  });

  const startListening = useCallback(async () => {
    try {
      if (!ExpoSpeechRecognitionModule || !ExpoSpeechRecognitionModule.isRecognitionAvailable()) {
        if (onUnavailableRef.current) onUnavailableRef.current();
        else toast.error("Voice search is not supported on this device.");
        return;
      }
      const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!permission.granted) {
        toast.error("Microphone access denied. Please allow permission.");
        return;
      }
      activeRef.current = true;
      ExpoSpeechRecognitionModule.start({ lang: "en-IN", interimResults: false, maxAlternatives: 1, continuous: false });
    } catch (error) {
      activeRef.current = false;
      console.warn("Speech recognition initialization failed:", error);
      toast.error("Could not start voice search.");
    }
  }, [onUnavailableRef]);

  // Release the recognizer if the owner unmounts mid-session.
  useEffect(
    () => () => {
      if (activeRef.current) {
        activeRef.current = false;
        try {
          ExpoSpeechRecognitionModule?.abort();
        } catch {
          // already stopped
        }
      }
    },
    [],
  );

  return { isListening, startListening, stopListening };
}

export default useVoiceSearch;
