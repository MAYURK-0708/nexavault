import React, { useState } from "react";
import { View, StyleSheet, TextInput, Pressable, Alert } from "react-native";
import { useNavigation, useRoute, RouteProp } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";

import { ScreenKeyboardAwareScrollView } from "@/components/ScreenKeyboardAwareScrollView";
import { ThemedText } from "@/components/ThemedText";
import { Button } from "@/components/Button";
import { useTheme } from "@/hooks/useTheme";
import { useLanguage } from "@/contexts/LanguageContext";
import { Spacing, BorderRadius, NexaVaultColors, Shadows } from "@/constants/theme";
import { RootStackParamList } from "@/navigation/RootNavigator";
import { FlatList, Modal, ActivityIndicator } from "react-native";

const RECENT_CONTACTS = [
  { id: "1", name: "Rahul Sharma", upiId: "rahul@upi", avatar: "R" },
  { id: "2", name: "Priya Patel", upiId: "priya@ybl", avatar: "P" },
  { id: "3", name: "Amit Kumar", upiId: "amit@paytm", avatar: "A" },
  { id: "4", name: "Sunita Devi", upiId: "sunita@okaxis", avatar: "S" },
];

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

function ContactCard({
  contact,
  isSelected,
  onSelect,
}: {
  contact: typeof RECENT_CONTACTS[0];
  isSelected: boolean;
  onSelect: () => void;
}) {
  const { theme } = useTheme();
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <AnimatedPressable
      onPress={onSelect}
      onPressIn={() => {
        scale.value = withSpring(0.95, { damping: 15, stiffness: 200 });
      }}
      onPressOut={() => {
        scale.value = withSpring(1, { damping: 15, stiffness: 200 });
      }}
      style={[
        styles.contactCard,
        {
          backgroundColor: isSelected ? NexaVaultColors.primary + "15" : theme.card,
          borderColor: isSelected ? NexaVaultColors.primary : theme.border,
        },
        animatedStyle,
      ]}
    >
      <View style={[styles.avatar, { backgroundColor: NexaVaultColors.primary + "30" }]}>
        <ThemedText style={[styles.avatarText, { color: NexaVaultColors.primary }]}>
          {contact.avatar}
        </ThemedText>
      </View>
      <View style={styles.contactInfo}>
        <ThemedText style={styles.contactName}>{contact.name}</ThemedText>
        <ThemedText type="caption" style={{ color: theme.textSecondary }}>
          {contact.upiId}
        </ThemedText>
      </View>
      {isSelected ? (
        <Feather name="check-circle" size={20} color={NexaVaultColors.primary} />
      ) : null}
    </AnimatedPressable>
  );
}

export default function SendMoneyScreen() {
  const { theme } = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<RootStackParamList, "SendMoney">>();
  const { t } = useLanguage();

  const [recipient, setRecipient] = useState(route.params?.recipient || "");
  const [recipientName, setRecipientName] = useState("");
  const [amount, setAmount] = useState(route.params?.amount || "");
  const [note, setNote] = useState("");
  const [selectedContact, setSelectedContact] = useState<string | null>(null);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [contactsModalVisible, setContactsModalVisible] = useState(false);
  const [contactsList, setContactsList] = useState<Array<any>>([]);
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const handleContactSelect = (contact: typeof RECENT_CONTACTS[0]) => {
    setSelectedContact(contact.id);
    setRecipient(contact.upiId);
    setRecipientName(contact.name);
  };

  // Clean phone number to digits only
  const normalizePhone = (phone: string) => phone.replace(/[^0-9+]/g, "");

  const loadContacts = async () => {
    setLoadingContacts(true);
    try {
      // Dynamic import so app still runs if expo-contacts isn't installed
      const ContactsModule = await import("expo-contacts");

      const { status } = await ContactsModule.requestPermissionsAsync();
      if (status !== "granted") {
        Alert.alert("Permission required", "Contacts permission is required to pick a contact.");
        setLoadingContacts(false);
        return;
      }

      const { data } = await ContactsModule.getContactsAsync({ fields: [ContactsModule.Fields.PhoneNumbers, ContactsModule.Fields.Emails] });
      if (!data || data.length === 0) {
        Alert.alert("No contacts", "No contacts found on this device.");
        setLoadingContacts(false);
        return;
      }

      // Map to simple list with at least one phone or email
      const mapped = data
        .map((c: any) => {
          const phone = c.phoneNumbers && c.phoneNumbers.length > 0 ? c.phoneNumbers[0].number : undefined;
          const email = c.emails && c.emails.length > 0 ? c.emails[0].email : undefined;
          return {
            id: c.id,
            name: c.name || (phone || email) || "Unknown",
            phone,
            email,
          };
        })
        .filter((c: any) => c.phone || c.email);

      setContactsList(mapped);
      setContactsModalVisible(true);
    } catch (err: any) {
      console.error("Contacts error", err);
      const msg = String(err && (err.message || err));
      const moduleNotFound = /Cannot find module|MODULE_NOT_FOUND|ERR_MODULE_NOT_FOUND/i.test(msg);
      if (moduleNotFound) {
        Alert.alert(
          "Dependency missing",
          "The 'expo-contacts' package is not installed. To enable contact picking run:\n\nnpx expo install expo-contacts\n\nThen restart the app."
        );
      } else {
        Alert.alert("Error", "Unable to load contacts.");
      }
    } finally {
      setLoadingContacts(false);
    }
  };

  const filteredContacts = contactsList.filter((c: any) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      (c.name && c.name.toLowerCase().includes(q)) ||
      (c.phone && c.phone.toLowerCase().includes(q)) ||
      (c.email && c.email.toLowerCase().includes(q))
    );
  });

  const handleReviewPayment = () => {
    if (!recipient || !amount) {
      Alert.alert("Missing Information", "Please enter recipient and amount");
      return;
    }
    setShowConfirmation(true);
  };

  const handleConfirmPayment = () => {
    Alert.alert(
      "Payment Initiated",
      `Sending ₹${amount} to ${recipient}`,
      [
        {
          text: "OK",
          onPress: () => navigation.goBack(),
        },
      ]
    );
  };

  if (showConfirmation) {
    return (
      <ScreenKeyboardAwareScrollView>
        <View style={styles.confirmationContainer}>
          <View style={[styles.confirmIcon, { backgroundColor: NexaVaultColors.primary + "15" }]}>
            <Feather name="send" size={48} color={NexaVaultColors.primary} />
          </View>

          <ThemedText type="h3" style={styles.confirmTitle}>
            Confirm Payment
          </ThemedText>

          <View style={[styles.confirmCard, { backgroundColor: theme.card }, Shadows.md]}>
            <View style={styles.confirmRow}>
              <ThemedText type="small" style={{ color: theme.textSecondary }}>
                Sending to
              </ThemedText>
              <ThemedText style={styles.confirmValue}>{recipient}</ThemedText>
            </View>
            <View style={styles.confirmDivider} />
            <View style={styles.confirmRow}>
              <ThemedText type="small" style={{ color: theme.textSecondary }}>
                Amount
              </ThemedText>
              <ThemedText type="h2" style={{ color: NexaVaultColors.primary }}>
                ₹ {parseFloat(amount).toLocaleString("en-IN")}
              </ThemedText>
            </View>
            {note ? (
              <>
                <View style={styles.confirmDivider} />
                <View style={styles.confirmRow}>
                  <ThemedText type="small" style={{ color: theme.textSecondary }}>
                    Note
                  </ThemedText>
                  <ThemedText>{note}</ThemedText>
                </View>
              </>
            ) : null}
          </View>

          <View style={styles.confirmButtons}>
            <Button
              onPress={handleConfirmPayment}
              style={{ backgroundColor: NexaVaultColors.primary, flex: 1 }}
            >
              {t("confirm")}
            </Button>
            <Pressable
              onPress={() => setShowConfirmation(false)}
              style={[styles.cancelButton, { borderColor: theme.border }]}
            >
              <ThemedText>{t("cancel")}</ThemedText>
            </Pressable>
          </View>
        </View>
      </ScreenKeyboardAwareScrollView>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.backgroundRoot }}>
      <ScreenKeyboardAwareScrollView>
        {/* Contacts picker modal */}
        <Modal visible={contactsModalVisible} animationType="slide" onRequestClose={() => setContactsModalVisible(false)}>
          <View style={{ flex: 1, padding: Spacing.lg, backgroundColor: theme.backgroundRoot }}>
          <ThemedText type="h3">Select Contact</ThemedText>
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search name, phone or email"
            placeholderTextColor={theme.textSecondary}
            style={[
              styles.searchInput,
              { marginTop: Spacing.md, marginBottom: Spacing.md, backgroundColor: theme.card, color: theme.text },
            ]}
            multiline={false}
            returnKeyType="search"
          />
          {loadingContacts ? (
            <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
              <ActivityIndicator size="large" color={NexaVaultColors.primary} />
            </View>
          ) : (
            <FlatList
              data={filteredContacts}
              keyExtractor={(item) => item.id}
              contentContainerStyle={{ paddingBottom: Spacing.lg }}
              ListEmptyComponent={() => (
                <View style={{ padding: Spacing.lg, alignItems: "center" }}>
                  <ThemedText type="small" style={{ color: theme.textSecondary }}>No contacts found.</ThemedText>
                </View>
              )}
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => {
                    // Select contact: use phone if available else email
                    const recipientId = item.phone ? normalizePhone(item.phone) : item.email;
                    setRecipient(recipientId);
                    setRecipientName(item.name);
                    setSelectedContact(item.id);
                    setContactsModalVisible(false);
                    setSearchQuery("");
                    // show name briefly then keep user on SendMoney screen to enter amount
                    Alert.alert("Selected", `${item.name} (${recipientId})`);
                  }}
                  style={[
                    styles.contactCard,
                    { marginBottom: Spacing.sm, backgroundColor: theme.card, borderColor: theme.border },
                  ]}
                >
                  <View style={[styles.avatar, { backgroundColor: NexaVaultColors.primary + "30" }]}> 
                    <ThemedText style={[styles.avatarText, { color: NexaVaultColors.primary }]}> 
                      {item.name ? item.name.charAt(0) : "#"}
                    </ThemedText>
                  </View>
                  <View style={styles.contactInfo}>
                    <ThemedText style={[styles.contactName, { color: theme.text }]}>{item.name}</ThemedText>
                    <ThemedText type="caption" style={{ color: theme.textSecondary }}>
                      {item.phone || item.email}
                    </ThemedText>
                  </View>
                </Pressable>
              )}
            />
          )}
          <Button onPress={() => { setContactsModalVisible(false); setSearchQuery(""); }} style={{ marginTop: Spacing.lg }}>
            Close
          </Button>
        </View>
      </Modal>
      <View style={styles.section}>
        <ThemedText type="small" style={[styles.sectionLabel, { color: theme.textSecondary }]}>
          Recent Contacts
        </ThemedText>
        <View style={styles.contactsGrid}>
          {RECENT_CONTACTS.map((contact) => (
            <ContactCard
              key={contact.id}
              contact={contact}
              isSelected={selectedContact === contact.id}
              onSelect={() => handleContactSelect(contact)}
            />
          ))}
          <Pressable onPress={loadContacts} style={[styles.qrButton, { marginTop: Spacing.md }]}> 
            <Feather name="phone" size={18} color={NexaVaultColors.primary} />
            <ThemedText style={{ color: NexaVaultColors.primary, marginLeft: Spacing.sm }}>Pick from Contacts</ThemedText>
          </Pressable>
        </View>
      </View>

      <View style={styles.section}>
        <ThemedText type="small" style={[styles.sectionLabel, { color: theme.textSecondary }]}>
          {t("recipientUpi")}
        </ThemedText>
        {recipientName ? (
          <View style={[styles.selectedContactCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <View style={[styles.avatar, { backgroundColor: NexaVaultColors.primary + "30" }]}>
              <ThemedText style={[styles.avatarText, { color: NexaVaultColors.primary }]}>
                {recipientName.charAt(0).toUpperCase()}
              </ThemedText>
            </View>
            <View style={{ flex: 1 }}>
              <ThemedText style={{ color: theme.text, fontWeight: "500" }}>{recipientName}</ThemedText>
              <ThemedText type="small" style={{ color: theme.textSecondary, marginTop: 4 }}>
                {recipient}
              </ThemedText>
            </View>
            <Pressable
              onPress={() => {
                setRecipient("");
                setRecipientName("");
                setSelectedContact(null);
              }}
            >
              <Feather name="x" size={20} color={theme.textSecondary} />
            </Pressable>
          </View>
        ) : (
          <View style={styles.inputContainer}>
            <Feather name="user" size={20} color={theme.textSecondary} style={styles.inputIcon} />
            <TextInput
              style={[
                styles.input,
                { backgroundColor: theme.card, color: theme.text, borderColor: theme.border },
              ]}
              placeholder="Enter UPI ID or phone number"
              placeholderTextColor={theme.textSecondary}
              value={recipient}
              onChangeText={setRecipient}
              autoCapitalize="none"
            />
          </View>
        )}

        <Pressable
          onPress={() => navigation.navigate("QRScanner")}
          style={[styles.qrButton, { borderColor: NexaVaultColors.primary }]}
        >
          <Feather name="camera" size={20} color={NexaVaultColors.primary} />
          <ThemedText style={{ color: NexaVaultColors.primary, marginLeft: Spacing.sm }}>
            Scan QR Code
          </ThemedText>
        </Pressable>
      </View>

      <View style={styles.section}>
        <ThemedText type="small" style={[styles.sectionLabel, { color: theme.textSecondary }]}>
          {t("amount")}
        </ThemedText>
        <View style={styles.amountContainer}>
          <ThemedText type="h1" style={styles.currencySymbol}>
            ₹
          </ThemedText>
          <TextInput
            style={[styles.amountInput, { color: theme.text }]}
            placeholder="0"
            placeholderTextColor={theme.textSecondary}
            value={amount}
            onChangeText={setAmount}
            keyboardType="numeric"
          />
        </View>
      </View>

      <View style={styles.section}>
        <ThemedText type="small" style={[styles.sectionLabel, { color: theme.textSecondary }]}>
          {t("note")}
        </ThemedText>
        <TextInput
          style={[
            styles.noteInput,
            { backgroundColor: theme.card, color: theme.text, borderColor: theme.border },
          ]}
          placeholder="Add a note (optional)"
          placeholderTextColor={theme.textSecondary}
          value={note}
          onChangeText={setNote}
          multiline
        />
      </View>

      <Button
        onPress={handleReviewPayment}
        disabled={!recipient || !amount}
        style={{ backgroundColor: NexaVaultColors.primary, marginTop: Spacing.xl }}
      >
        {t("reviewPayment")}
      </Button>
      </ScreenKeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginBottom: Spacing.xl,
  },
  sectionLabel: {
    marginBottom: Spacing.md,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  contactsGrid: {
    gap: Spacing.sm,
  },
  contactCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
  },
  selectedContactCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    marginBottom: Spacing.md,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    marginRight: Spacing.md,
  },
  avatarText: {
    fontSize: 18,
    fontWeight: "600",
  },
  contactInfo: {
    flex: 1,
  },
  contactName: {
    fontWeight: "500",
    marginBottom: 2,
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
  },
  inputIcon: {
    position: "absolute",
    left: Spacing.lg,
    zIndex: 1,
  },
  input: {
    flex: 1,
    height: 52,
    paddingLeft: Spacing["4xl"],
    paddingRight: Spacing.lg,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    fontSize: 16,
  },
  searchInput: {
    height: 44,
    paddingHorizontal: Spacing.lg,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    fontSize: 16,
    textAlignVertical: "center",
  },
  qrButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderStyle: "dashed",
    marginTop: Spacing.md,
  },
  amountContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  currencySymbol: {
    fontSize: 36,
    marginRight: Spacing.sm,
  },
  amountInput: {
    fontSize: 48,
    fontWeight: "700",
    minWidth: 100,
    textAlign: "center",
  },
  noteInput: {
    height: 80,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    fontSize: 16,
    textAlignVertical: "top",
  },
  confirmationContainer: {
    alignItems: "center",
    paddingTop: Spacing["3xl"],
  },
  confirmIcon: {
    width: 100,
    height: 100,
    borderRadius: 50,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.xl,
  },
  confirmTitle: {
    marginBottom: Spacing.xl,
  },
  confirmCard: {
    width: "100%",
    padding: Spacing.xl,
    borderRadius: BorderRadius.lg,
    marginBottom: Spacing.xl,
  },
  confirmRow: {
    alignItems: "center",
    gap: Spacing.xs,
  },
  confirmValue: {
    fontSize: 16,
    fontWeight: "500",
  },
  confirmDivider: {
    height: 1,
    backgroundColor: "#E0E0E0",
    marginVertical: Spacing.lg,
  },
  confirmButtons: {
    flexDirection: "row",
    gap: Spacing.md,
    width: "100%",
  },
  cancelButton: {
    flex: 1,
    height: 52,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: BorderRadius.full,
    borderWidth: 1,
  },
});
