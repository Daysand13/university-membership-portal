import { useCallback, useRef, useState } from "react";
import { View } from "react-native";
import { WebView, type WebViewNavigation } from "react-native-webview";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../src/api/client";
import { makeStyles, useTheme } from "../src/a11y/preferences";
import { ReadableScreen } from "../src/a11y/reading";
import { Button, Loading, Screen } from "../src/ui/components";
import { Text } from "../src/ui/Text";
import { radius, spacing } from "../src/theme";

/**
 * Paystack's checkout, inside the app.
 *
 * This is the one page in the app that isn't the app's own: card details
 * and Mobile Money approvals belong on the payment provider's page, never
 * in ours. The moment Paystack hands the person back (to the return
 * address the server gave it), the page is stopped and the app confirms
 * the payment itself and says how it went, in the app.
 */

type Outcome = { status: "SUCCESS" | "FAILED" | "UNKNOWN"; message: string };

const useStyles = makeStyles((t) => ({
  progress: { height: 3, backgroundColor: t.colours.gold },
  secure: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: t.colours.surface,
    borderBottomWidth: t.border,
    borderBottomColor: t.colours.line,
  },
  secureText: { flex: 1, fontSize: t.type.small, color: t.colours.muted, lineHeight: t.type.small * 1.4 },
  result: { alignItems: "center", gap: spacing.md, paddingTop: spacing.xl },
  resultIcon: { width: 88, height: 88, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  resultTitle: { fontSize: t.type.title, fontWeight: "800", color: t.colours.heading, textAlign: "center" },
  resultBody: { fontSize: t.type.body, color: t.colours.ink, textAlign: "center", lineHeight: t.type.body * 1.5 },
}));

export default function CheckoutScreen() {
  const styles = useStyles();
  const theme = useTheme();
  const params = useLocalSearchParams<{ url?: string; returnUrl?: string; title?: string }>();
  const [progress, setProgress] = useState(0);
  const [checking, setChecking] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const done = useRef(false);

  const returnUrl = params.returnUrl ?? "";
  const siteOrigin = (() => {
    try {
      return new URL(returnUrl).origin;
    } catch {
      return "";
    }
  })();

  const finish = useCallback(async (url: string) => {
    if (done.current) return;
    done.current = true;
    let reference = "";
    try {
      const parsed = new URL(url);
      reference = parsed.searchParams.get("reference") ?? parsed.searchParams.get("trxref") ?? "";
    } catch {
      // Fall through to "unknown".
    }
    if (!reference) {
      setOutcome({ status: "UNKNOWN", message: "The payment was closed before it finished. Nothing was taken." });
      return;
    }
    setChecking(true);
    try {
      setOutcome(await api.post<Outcome>("/pay/verify", { reference }));
    } catch {
      setOutcome({
        status: "UNKNOWN",
        message: "We couldn't confirm the payment just now. If money left your account it will still be recorded, usually within a few minutes.",
      });
    } finally {
      setChecking(false);
    }
  }, []);

  const shouldLoad = useCallback(
    (request: WebViewNavigation) => {
      const url = request.url;
      if (returnUrl && url.startsWith(returnUrl)) {
        void finish(url);
        return false;
      }
      // Never the association's website: anything else of ours means the
      // checkout is over.
      if (siteOrigin && url.startsWith(siteOrigin)) {
        void finish(url);
        return false;
      }
      return url.startsWith("https://") || url.startsWith("about:");
    },
    [finish, returnUrl, siteOrigin],
  );

  if (outcome || checking) {
    const good = outcome?.status === "SUCCESS";
    const bad = outcome?.status === "FAILED";
    const tone = good ? theme.colours.success : bad ? theme.colours.danger : theme.colours.accentText;
    return (
      <Screen scroll>
        <Stack.Screen options={{ title: params.title ?? "Payment", headerBackVisible: !checking }} />
        {checking || !outcome ? (
          <Loading what="your payment" />
        ) : (
          <View style={styles.result}>
            <View style={[styles.resultIcon, { backgroundColor: theme.colours.surfacePressed }]}>
              <Ionicons
                name={good ? "checkmark-circle" : bad ? "close-circle" : "time"}
                size={64}
                color={tone}
                accessibilityElementsHidden
                importantForAccessibility="no"
              />
            </View>
            <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.resultTitle}>
              {good ? "Payment received" : bad ? "Payment didn't go through" : "Payment"}
            </Text>
            <Text style={styles.resultBody}>{outcome.message}</Text>
            <View style={{ alignSelf: "stretch", marginTop: spacing.md }}>
              <Button label="Done" onPress={() => router.back()} />
            </View>
          </View>
        )}
      </Screen>
    );
  }

  if (!params.url) {
    return (
      <Screen>
        <Text style={styles.resultBody}>This payment couldn&apos;t be started. Please go back and try again.</Text>
      </Screen>
    );
  }

  return (
    <ReadableScreen>
      <Stack.Screen options={{ title: params.title ?? "Payment" }} />
      <View style={{ flex: 1, backgroundColor: theme.colours.background }}>
        <View style={styles.secure}>
          <Ionicons name="lock-closed" size={16} color={theme.colours.success} accessibilityElementsHidden importantForAccessibility="no" />
          <Text style={styles.secureText}>Secure payment by Paystack. ASSN never sees your card or Mobile Money PIN.</Text>
        </View>
        {progress < 1 && (
          <View
            style={[styles.progress, { width: `${Math.max(5, Math.round(progress * 100))}%` }]}
            accessibilityElementsHidden
            importantForAccessibility="no"
          />
        )}
        <WebView
          source={{ uri: params.url }}
          incognito
          onShouldStartLoadWithRequest={shouldLoad}
          onLoadProgress={({ nativeEvent }) => setProgress(nativeEvent.progress)}
          setSupportMultipleWindows={false}
          allowFileAccess={false}
          style={{ flex: 1, backgroundColor: theme.colours.background }}
        />
      </View>
    </ReadableScreen>
  );
}
