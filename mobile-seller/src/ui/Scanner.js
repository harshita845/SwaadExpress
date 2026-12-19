// The web takes barcodes from a USB scanner that types into the search box. On the phone the camera
// reads them (expo-camera); the code then goes through the same search as a typed one. The camera
// permission is asked the first time the scanner is opened.
import { CameraView, useCameraPermissions } from "expo-camera";
import { useEffect, useRef } from "react";
import { Linking, StyleSheet, View } from "react-native";
import { Button, Modal, Text } from "./index";
import { slate } from "./theme";

const TYPES = ["ean13", "ean8", "upc_a", "upc_e", "code128", "code39", "code93", "itf14", "codabar", "qr"];

export default function Scanner({ open, onClose, onCode }) {
  const [permission, ask] = useCameraPermissions();
  const done = useRef(false);
  // Each time the scanner opens it reads one code.
  useEffect(() => {
    if (open) done.current = false;
  }, [open]);
  const read = ({ data }) => {
    if (done.current || !data) return;
    done.current = true;
    onCode(String(data).trim());
  };
  const close = () => onClose();
  let body;
  if (!permission) body = null;
  else if (!permission.granted) {
    body = (
      <View style={{ gap: 12, alignItems: "center", paddingVertical: 16 }}>
        <Text size={14} color={slate[600]} align="center">Allow the camera to scan barcodes.</Text>
        {permission.canAskAgain ? <Button onPress={ask}>Allow camera</Button> : <Button variant="outline" onPress={() => Linking.openSettings()}>Open settings</Button>}
      </View>
    );
  } else {
    body = (
      <View style={styles.frame}>
        <CameraView style={StyleSheet.absoluteFill} facing="back" ratio="4:3" barcodeScannerSettings={{ barcodeTypes: TYPES }} onBarcodeScanned={open ? read : undefined} />
        <View pointerEvents="none" style={styles.aim} />
      </View>
    );
  }
  return (
    <Modal open={open} onClose={close} title="Scan a barcode" subtitle="Hold the code inside the box">
      {open ? body : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  // On Android the camera surface is not clipped by overflow, so the preview is fitted inside the
  // frame (ratio "4:3" makes it FIT, not FILL) and the frame has a phone camera's 3:4 shape.
  frame: { width: "100%", aspectRatio: 3 / 4, maxHeight: 460, borderRadius: 12, overflow: "hidden", backgroundColor: "#000", alignItems: "center", justifyContent: "center" },
  aim: { width: "75%", height: 120, borderWidth: 2, borderColor: "#F3D27A", borderRadius: 10 },
});
