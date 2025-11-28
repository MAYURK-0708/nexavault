import React, { useState, useEffect } from "react";
import {
  View,
  StyleSheet,
  Pressable,
  Platform,
  Linking,
  Modal,
  KeyboardAvoidingView,
  TextInput,
  Alert,
  ActivityIndicator,
} from "react-native";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { CameraView, useCameraPermissions } from "expo-camera";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  Easing,
} from "react-native-reanimated";

import { ThemedText } from "@/components/ThemedText";
import { Button } from "@/components/Button";
import { useTheme } from "@/hooks/useTheme";
import { useLanguage } from "@/contexts/LanguageContext";
import { Spacing, BorderRadius, NexaVaultColors } from "@/constants/theme";
import { RootStackParamList } from "@/navigation/RootNavigator";

/**
 * Helper: parse query string from upi://pay?....
 * Returns an object of key -> value (decoded).
 */
function parseQuery(uri: string) {
  const qIndex = uri.indexOf("?");
  if (qIndex === -1) return {};
  const q = uri.slice(qIndex + 1);
  const parts = q.split("&");
  const out: Record<string, string> = {};
  for (const p of parts) {
    const [k, ...rest] = p.split("=");
    if (!k) continue;
    out[k] = decodeURIComponent(rest.join("=") || "");
  }
  return out;
}

/**
 * Helper: build UPI URI from base fields (pa, pn, tr, mc, etc.)
 * Ensure amount and currency added.
 */
function buildUpiUri(
  fields: Record<string, string>,
  amount?: string,
  note?: string
) {
  const params = { ...fields };
  if (amount) params.am = amount;
  if (note) params.tn = note;
  // Always add currency
  params.cu = params.cu || "INR";

  const encoded = Object.entries(params)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join("&");

  return `upi://pay?${encoded}`;
}

export default function QRScannerScreen() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { t } = useLanguage();
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [scannedData, setScannedData] = useState<string | null>(null);
  const [scannedFields, setScannedFields] = useState<Record<string, string> | null>(null);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [enableTorch, setEnableTorch] = useState(false);
  const [facing, setFacing] = useState<"back" | "front">("back");
  const [scanningEnabled, setScanningEnabled] = useState(true);

  const scanLinePosition = useSharedValue(0);

  useEffect(() => {
    scanLinePosition.value = withRepeat(
      withTiming(1, { duration: 2000, easing: Easing.linear }),
      -1,
      true
    );
  }, []);

  const scanLineStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: scanLinePosition.value * 200 }],
  }));

  const handleBarCodeScanned = ({ data }: { data: string }) => {
    if (!scanningEnabled) return;
    setScanningEnabled(false);

    setScannedData(data);

    // If the scanned data is a UPI link, parse it
    if (data && data.startsWith("upi://")) {
      const fields = parseQuery(data);
      setScannedFields(fields);
      setShowPaymentModal(true);
    } else {
      // If not UPI, show raw content and allow scan again
      Alert.alert("Scanned", data, [
        { text: "OK", onPress: () => setScanningEnabled(true) },
      ]);
    }
  };

  async function onPayConfirm() {
    if (!scannedFields) return;

    // basic validation
    if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) {
      Alert.alert(
        "Invalid amount",
        "Enter a valid numeric amount greater than zero."
      );
      return;
    }

    // Build fresh UPI URI with amount + currency + optional note
    const uri = buildUpiUri(scannedFields, amount, note);

    try {
      const canOpen = await Linking.canOpenURL(uri);
      if (!canOpen) {
        Alert.alert(
          "No UPI app",
          "No UPI app found that can handle the payment link on this device."
        );
        return;
      }

      // open the UPI app - user will complete payment there
      await Linking.openURL(uri);

      // optionally close modal & enable re-scan
      setShowPaymentModal(false);
      setAmount("");
      setNote("");
      setScannedFields(null);
      setScannedData(null);
      setScanningEnabled(true);
    } catch (err) {
      console.error("Open UPI error", err);
      Alert.alert("Error", "Unable to open UPI app. " + String(err));
      setScanningEnabled(true);
    }
  }

  if (!permission) {
    return (
      <View style={[styles.container, { backgroundColor: theme.backgroundRoot }]}>
        <ThemedText>Loading camera...</ThemedText>
      </View>
    );
  }

  if (!permission.granted) {
    if (permission.status === "denied" && !permission.canAskAgain) {
      return (
        <View
          style={[
            styles.container,
            {
              backgroundColor: theme.backgroundRoot,
              paddingTop: insets.top + Spacing.xl,
              paddingBottom: insets.bottom + Spacing.xl,
            },
          ]}
        >
          <View style={styles.permissionContainer}>
            <View style={[styles.iconCircle, { backgroundColor: NexaVaultColors.warning + "20" }]}>
              <Feather name="camera-off" size={48} color={NexaVaultColors.warning} />
            </View>
            <ThemedText type="h3" style={styles.permissionTitle}>
              Camera Access Required
            </ThemedText>
            <ThemedText type="small" style={[styles.permissionText, { color: theme.textSecondary }]}>
              Please enable camera access in your device settings to scan QR codes for payments.
            </ThemedText>
            {Platform.OS !== "web" ? (
              <Button
                onPress={async () => {
                  try {
                    await Linking.openSettings();
                  } catch (error) {
                    console.log("Cannot open settings");
                  }
                }}
                style={{ backgroundColor: NexaVaultColors.primary, marginTop: Spacing.xl }}
              >
                Open Settings
              </Button>
            ) : null}
            <Pressable
              onPress={() => navigation.goBack()}
              style={styles.backButton}
            >
              <ThemedText style={{ color: theme.textSecondary }}>Go Back</ThemedText>
            </Pressable>
          </View>
        </View>
      );
    }

    return (
      <View
        style={[
          styles.container,
          {
            backgroundColor: theme.backgroundRoot,
            paddingTop: insets.top + Spacing.xl,
            paddingBottom: insets.bottom + Spacing.xl,
          },
        ]}
      >
        <View style={styles.permissionContainer}>
          <View style={[styles.iconCircle, { backgroundColor: NexaVaultColors.primary + "20" }]}>
            <Feather name="camera" size={48} color={NexaVaultColors.primary} />
          </View>
          <ThemedText type="h3" style={styles.permissionTitle}>
            Camera Permission
          </ThemedText>
          <ThemedText type="small" style={[styles.permissionText, { color: theme.textSecondary }]}>
            NEXAVAULT needs camera access to scan QR codes for secure payments.
          </ThemedText>
          <Button
            onPress={requestPermission}
            style={{ backgroundColor: NexaVaultColors.primary, marginTop: Spacing.xl }}
          >
            Enable Camera
          </Button>
        </View>
      </View>
    );
  }

  if (Platform.OS === "web") {
    return (
      <View
        style={[
          styles.container,
          {
            backgroundColor: theme.backgroundRoot,
            paddingTop: insets.top + Spacing.xl,
            paddingBottom: insets.bottom + Spacing.xl,
          },
        ]}
      >
        <View style={styles.permissionContainer}>
          <View style={[styles.iconCircle, { backgroundColor: NexaVaultColors.info + "20" }]}>
            <Feather name="smartphone" size={48} color={NexaVaultColors.info} />
          </View>
          <ThemedText type="h3" style={styles.permissionTitle}>
            Use Expo Go
          </ThemedText>
          <ThemedText type="small" style={[styles.permissionText, { color: theme.textSecondary }]}>
            Run in Expo Go to use the QR scanner feature. The camera is not available on web.
          </ThemedText>
          <Pressable
            onPress={() => navigation.navigate("SendMoney")}
            style={[styles.manualButton, { borderColor: NexaVaultColors.primary }]}
          >
            <Feather name="edit-3" size={20} color={NexaVaultColors.primary} />
            <ThemedText style={{ color: NexaVaultColors.primary, marginLeft: Spacing.sm }}>
              {t("manualEntry")}
            </ThemedText>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: "#000" }]}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing={facing}
        enableTorch={enableTorch}
        onBarcodeScanned={scanningEnabled ? handleBarCodeScanned : undefined}
        barcodeScannerSettings={{
          barcodeTypes: ["qr"],
        }}
      />

      <View style={styles.overlay}>
        <View style={[styles.overlayTop, { paddingTop: insets.top + 60 }]}>
          <Pressable
            onPress={() => navigation.goBack()}
            style={styles.closeButton}
          >
            <Feather name="x" size={24} color="#FFFFFF" />
          </Pressable>
        </View>

        <View style={styles.scannerContainer}>
          <View style={styles.scannerFrame}>
            <View style={[styles.corner, styles.topLeft]} />
            <View style={[styles.corner, styles.topRight]} />
            <View style={[styles.corner, styles.bottomLeft]} />
            <View style={[styles.corner, styles.bottomRight]} />
            <Animated.View style={[styles.scanLine, scanLineStyle]} />
          </View>
        </View>

        <View style={styles.overlayBottom}>
          <ThemedText style={styles.scanText}>{t("scanQrCode")}</ThemedText>
          <ThemedText style={styles.scanSubtext}>
            Point your camera at a UPI QR code
          </ThemedText>

          <View style={styles.buttonRow}>
            <Pressable
              onPress={() => {
                setScanningEnabled(true);
                setScannedData(null);
                setScannedFields(null);
              }}
              style={[styles.actionButton, { backgroundColor: NexaVaultColors.primary }]}
            >
              <Feather name="refresh-cw" size={20} color="#FFFFFF" />
              <ThemedText style={{ color: "#FFFFFF", marginLeft: Spacing.xs, fontWeight: "600" }}>
                Rescan
              </ThemedText>
            </Pressable>
          </View>

          <View style={styles.controlRow}>
            <Pressable
              onPress={() => setEnableTorch((prev) => !prev)}
              style={[styles.controlButton, { backgroundColor: enableTorch ? NexaVaultColors.primary : "#333" }]}
            >
              <Feather name={enableTorch ? "zap" : "zap-off"} size={18} color="#FFFFFF" />
              <ThemedText style={{ color: "#FFFFFF", marginTop: Spacing.xs, fontSize: 10 }}>
                {enableTorch ? "On" : "Off"}
              </ThemedText>
            </Pressable>

            <Pressable
              onPress={() => setFacing((prev) => (prev === "back" ? "front" : "back"))}
              style={[styles.controlButton, { backgroundColor: "#333" }]}
            >
              <Feather name="rotate-cw" size={18} color="#FFFFFF" />
              <ThemedText style={{ color: "#FFFFFF", marginTop: Spacing.xs, fontSize: 10 }}>
                Flip
              </ThemedText>
            </Pressable>

            <Pressable
              onPress={() => navigation.goBack()}
              style={[styles.controlButton, { backgroundColor: "#333" }]}
            >
              <Feather name="x" size={18} color="#FFFFFF" />
              <ThemedText style={{ color: "#FFFFFF", marginTop: Spacing.xs, fontSize: 10 }}>
                Close
              </ThemedText>
            </Pressable>
          </View>
        </View>
      </View>

      {/* Payment Modal */}
      <Modal
        visible={showPaymentModal}
        animationType="slide"
        transparent
        onRequestClose={() => setShowPaymentModal(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={[styles.modalWrap, { backgroundColor: "rgba(0,0,0,0.5)" }]}
        >
          <View style={[styles.modalInner, { backgroundColor: theme.backgroundRoot }]}>
            <ThemedText type="h3" style={[styles.modalTitle, { color: theme.text }]}>
              Pay {scannedFields?.pn ? `to ${scannedFields.pn}` : "Recipient"}
            </ThemedText>

            <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>
              UPI ID
            </ThemedText>
            <ThemedText type="body" style={[styles.value, { color: theme.text }]}>
              {scannedFields?.pa || scannedData}
            </ThemedText>

            <ThemedText type="small" style={[styles.label, { color: theme.textSecondary, marginTop: Spacing.md }]}>
              Enter amount (INR)
            </ThemedText>
            <TextInput
              style={[
                styles.input,
                {
                  borderColor: theme.textSecondary,
                  color: theme.text,
                  backgroundColor: theme.backgroundSecondary,
                },
              ]}
              placeholder="e.g. 250.00"
              placeholderTextColor={theme.textSecondary}
              keyboardType="decimal-pad"
              value={amount}
              onChangeText={setAmount}
            />

            <ThemedText type="small" style={[styles.label, { color: theme.textSecondary, marginTop: Spacing.md }]}>
              Note (optional)
            </ThemedText>
            <TextInput
              style={[
                styles.input,
                {
                  borderColor: theme.textSecondary,
                  color: theme.text,
                  backgroundColor: theme.backgroundSecondary,
                },
              ]}
              placeholder="For what?"
              placeholderTextColor={theme.textSecondary}
              value={note}
              onChangeText={setNote}
            />

            <View style={styles.modalButtonRow}>
              <Pressable
                style={[styles.modalButton, { backgroundColor: theme.backgroundSecondary }]}
                onPress={() => {
                  setShowPaymentModal(false);
                  setScanningEnabled(true);
                  setAmount("");
                  setNote("");
                  setScannedFields(null);
                  setScannedData(null);
                }}
              >
                <ThemedText style={{ color: theme.textSecondary, fontWeight: "600" }}>Cancel</ThemedText>
              </Pressable>

              <Pressable
                style={[styles.modalButton, { backgroundColor: NexaVaultColors.primary }]}
                onPress={onPayConfirm}
              >
                <ThemedText style={{ color: "#FFFFFF", fontWeight: "600" }}>Pay</ThemedText>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  permissionContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: Spacing.xl,
  },
  iconCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.xl,
  },
  permissionTitle: {
    textAlign: "center",
    marginBottom: Spacing.md,
  },
  permissionText: {
    textAlign: "center",
    paddingHorizontal: Spacing.lg,
  },
  backButton: {
    marginTop: Spacing.xl,
    padding: Spacing.md,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "space-between",
  },
  overlayTop: {
    alignItems: "flex-end",
    paddingHorizontal: Spacing.lg,
  },
  closeButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(0,0,0,0.5)",
    alignItems: "center",
    justifyContent: "center",
  },
  scannerContainer: {
    alignItems: "center",
    justifyContent: "center",
  },
  scannerFrame: {
    width: 250,
    height: 250,
    position: "relative",
  },
  corner: {
    position: "absolute",
    width: 30,
    height: 30,
    borderColor: "#FFFFFF",
  },
  topLeft: {
    top: 0,
    left: 0,
    borderTopWidth: 3,
    borderLeftWidth: 3,
  },
  topRight: {
    top: 0,
    right: 0,
    borderTopWidth: 3,
    borderRightWidth: 3,
  },
  bottomLeft: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 3,
    borderLeftWidth: 3,
  },
  bottomRight: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 3,
    borderRightWidth: 3,
  },
  scanLine: {
    position: "absolute",
    left: 10,
    right: 10,
    height: 2,
    backgroundColor: NexaVaultColors.primary,
    top: 25,
  },
  overlayBottom: {
    alignItems: "center",
    paddingBottom: 100,
    paddingHorizontal: Spacing.xl,
  },
  scanText: {
    color: "#FFFFFF",
    fontSize: 20,
    fontWeight: "600",
    marginBottom: Spacing.sm,
  },
  scanSubtext: {
    color: "rgba(255,255,255,0.7)",
    fontSize: 14,
    marginBottom: Spacing.xl,
  },
  buttonRow: {
    flexDirection: "row",
    gap: Spacing.md,
    marginTop: Spacing.lg,
    marginBottom: Spacing.md,
  },
  actionButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.md,
  },
  controlRow: {
    flexDirection: "row",
    gap: Spacing.sm,
    justifyContent: "center",
    marginTop: Spacing.md,
  },
  controlButton: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: "center",
    justifyContent: "center",
  },
  manualButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.xl,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
  },
  modalWrap: {
    flex: 1,
    justifyContent: "flex-end",
  },
  modalInner: {
    padding: Spacing.xl,
    borderTopLeftRadius: BorderRadius.lg,
    borderTopRightRadius: BorderRadius.lg,
    maxHeight: "90%",
  },
  modalTitle: {
    marginBottom: Spacing.md,
    fontWeight: "600",
  },
  label: {
    marginTop: Spacing.md,
    fontSize: 12,
  },
  value: {
    fontSize: 14,
    marginTop: Spacing.xs,
    marginBottom: Spacing.md,
  },
  input: {
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    marginTop: Spacing.xs,
    fontSize: 14,
  },
  modalButtonRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: Spacing.xl,
    gap: Spacing.md,
  },
  modalButton: {
    flex: 1,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  /* Offline OTP styles removed */
});
