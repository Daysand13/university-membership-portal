import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BackHandler, Linking, Pressable, View } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { WebView, type WebViewNavigation } from "react-native-webview";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../src/api/client";
import { makeStyles, useTheme } from "../src/a11y/preferences";
import { Loading, Problem, Screen } from "../src/ui/components";
import { SITE_URL } from "../src/config";
import { decideNavigation, isPaymentUrl, isSiteUrl, pageTitle, siteHostOf } from "../src/services/web-rules";

/**
 * A page of the association's website, inside the app and already signed in.
 *
 * Every website page a member, graduate or patron has is reachable this
 * way, so nothing is only on the website. The page is fetched through a
 * one-time pass (POST /web-session, then /app-open on the website), which
 * starts an ordinary website session for the same person.
 *
 *  - Nothing stays signed in on the phone: the view is incognito, so its
 *    cookies go when the screen closes.
 *  - The page follows the app's display settings (dark mode, high contrast,
 *    text size), set in the website's own storage before it draws, and the
 *    website hides its own header and footer because the app has its own.
 *  - Only the association's site opens here, and Paystack during a
 *    payment; anything else opens on the phone (src/services/web-rules.ts).
 *    A file (a CV, a receipt, a letter) goes to the browser through a
 *    fresh pass, so it arrives as a file.
 *  - Android's back button goes back a page before it leaves the screen.
 *  - Calls work here: the microphone and camera are asked for when the call
 *    asks for them. Sharing a screen needs the browser (the header button).
 */

const SITE_HOST = siteHostOf(SITE_URL);

const useStyles = makeStyles((t) => ({
  progress: { height: 3, backgroundColor: t.colours.gold },
  headerButton: { minWidth: 48, minHeight: 48, alignItems: "center", justifyContent: "center" },
}));

export default function WebPageScreen() {
  const styles = useStyles();
  const theme = useTheme();
  const params = useLocalSearchParams<{ path?: string; title?: string }>();
  const startPath = typeof params.path === "string" && params.path.startsWith("/") ? params.path : "/";
  const [url, setUrl] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [title, setTitle] = useState(typeof params.title === "string" ? params.title : "ASSN");
  const [currentPath, setCurrentPath] = useState(startPath);
  const canGoBack = useRef(false);
  const inPayment = useRef(false);
  const view = useRef<WebView>(null);

  const open = useCallback(async () => {
    setProblem(null);
    setUrl(null);
    try {
      const reply = await api.post<{ url: string }>("/web-session", { path: startPath });
      setUrl(reply.url);
    } catch (err) {
      setProblem(err instanceof Error ? err.message : "This page couldn't be opened.");
    }
  }, [startPath]);

  useEffect(() => {
    void open();
  }, [open]);

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (canGoBack.current && view.current) {
        view.current.goBack();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, []);

  /** Opens a path in the phone's browser, signed in, for downloads and "open in browser". */
  const openInBrowser = useCallback(async (path: string) => {
    try {
      const reply = await api.post<{ url: string }>("/web-session", { path });
      await Linking.openURL(reply.url);
    } catch {
      await Linking.openURL(`${SITE_URL}${path}`);
    }
  }, []);

  // The website reads these before it draws; set here, before it loads.
  const prepare = useMemo(() => {
    const settings = {
      "a11y-theme": theme.dark ? "dark" : "light",
      "a11y-text-size": theme.textSize,
      "a11y-contrast": theme.highContrast ? "high" : "normal",
    };
    return `(function(){try{document.documentElement.setAttribute('data-in-app','1');var s=window.localStorage;var v=${JSON.stringify(settings)};for(var k in v){s.setItem(k,v[k]);}}catch(e){}})();true;`;
  }, [theme.dark, theme.textSize, theme.highContrast]);

  const shouldLoad = useCallback(
    (request: { url: string; isTopFrame?: boolean }) => {
      const isTopFrame = request.isTopFrame !== false;
      const decision = decideNavigation(request.url, { siteHost: SITE_HOST, isTopFrame, inPayment: inPayment.current });
      if (isTopFrame && decision === "load") {
        if (isPaymentUrl(request.url)) inPayment.current = true;
        else if (isSiteUrl(request.url, SITE_HOST)) inPayment.current = false;
      }
      if (decision === "download") {
        const u = new URL(request.url);
        void openInBrowser(`${u.pathname}${u.search}`);
        return false;
      }
      if (decision === "outside") {
        Linking.openURL(request.url).catch(() => undefined);
        return false;
      }
      return true;
    },
    [openInBrowser],
  );

  const onNavigation = useCallback((state: WebViewNavigation) => {
    canGoBack.current = state.canGoBack;
    if (state.title) setTitle((previous) => pageTitle(state.title, previous));
    if (isSiteUrl(state.url, SITE_HOST)) {
      const u = new URL(state.url);
      if (!u.pathname.startsWith("/app-open")) setCurrentPath(`${u.pathname}${u.search}`);
    }
  }, []);

  const header = (
    <Stack.Screen
      options={{
        title,
        headerRight: () => (
          <Pressable
            onPress={() => void openInBrowser(currentPath)}
            accessibilityRole="button"
            accessibilityLabel="Open this page in your browser"
            style={styles.headerButton}
          >
            <Ionicons name="open-outline" size={22} color={theme.colours.onHeader} />
          </Pressable>
        ),
      }}
    />
  );

  if (problem) {
    return (
      <Screen>
        {header}
        <Problem message={problem} onRetry={() => void open()} />
      </Screen>
    );
  }
  if (!url) {
    return (
      <Screen>
        {header}
        <Loading what="the page" />
      </Screen>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.colours.background }}>
      {header}
      {progress < 1 && (
        <View
          style={[styles.progress, { width: `${Math.max(5, Math.round(progress * 100))}%` }]}
          accessibilityElementsHidden
          importantForAccessibility="no"
        />
      )}
      <WebView
        ref={view}
        source={{ uri: url }}
        incognito
        injectedJavaScriptBeforeContentLoaded={prepare}
        onShouldStartLoadWithRequest={shouldLoad}
        onNavigationStateChange={onNavigation}
        onLoadProgress={({ nativeEvent }) => setProgress(nativeEvent.progress)}
        onError={() => setProblem("The page couldn't load. Check your connection and try again.")}
        setSupportMultipleWindows={false}
        mediaCapturePermissionGrantType="grant"
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        allowFileAccess={false}
        style={{ flex: 1, backgroundColor: theme.colours.background }}
      />
    </View>
  );
}
