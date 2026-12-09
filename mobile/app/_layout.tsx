import { useEffect, useState } from "react";
import { Stack, router } from "expo-router";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import * as Notifications from "expo-notifications";
import { AuthProvider, useAuth } from "../src/auth/AuthContext";
import { DisplayProvider, useDisplay } from "../src/a11y/preferences";
import { ReadingProvider } from "../src/a11y/reading";
import { HeaderControls } from "../src/a11y/A11yControls";
import { prepareNotifications } from "../src/push/register";
import { destinationFor } from "../src/push/routes";
import { UpdateGate } from "../src/update/UpdateGate";
import { GradientHeader } from "../src/ui/components";

/**
 * The whole app, wrapped once — and which half of it somebody sees.
 *
 * Signed out, the app is the welcome screen, signing in, and the four ways
 * to join. Signed in, it is the dashboard with News, Events and More along
 * the bottom. The two halves are guarded (Stack.Protected): the moment a
 * session starts or ends, the router moves to the half that now applies.
 * Nothing navigates by hand on signing in — which is exactly where the
 * "signed in but still on the sign-in screen" fault lived.
 *
 * The splash stays up until both the saved session and the display settings
 * have been read, so nobody sees the welcome screen flash before their own
 * dashboard, or a frame of small text before the large text they chose.
 */

void SplashScreen.preventAutoHideAsync().catch(() => {});

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

function pathFrom(notification: Notifications.Notification | null): string | null {
  const path = notification?.request.content.data?.path;
  // Only our own paths, and only ones that look like a screen. A
  // notification is data from outside; it does not get to send the app
  // anywhere it likes.
  return typeof path === "string" && path.startsWith("/") && !path.startsWith("//") ? path : null;
}

function Navigation() {
  const auth = useAuth();
  const display = useDisplay();
  const ready = auth.ready && display.ready;
  const [pendingPath, setPendingPath] = useState<string | null>(null);

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  // A tapped notification is held until the person is signed in: opened
  // signed out, the article it names is behind the sign-in, and it should
  // still be where they land once they are through it.
  useEffect(() => {
    void prepareNotifications();
    void Notifications.getLastNotificationResponseAsync().then((response) => {
      const path = pathFrom(response?.notification ?? null);
      if (path) setPendingPath(path);
    });
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      const path = pathFrom(response.notification);
      if (path) setPendingPath(path);
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (ready && auth.signedIn && pendingPath) {
      // Every page a notification can name has a screen in the app; one it
      // doesn't recognise opens the dashboard, never the website.
      const destination = destinationFor(pendingPath);
      if (destination !== "/") router.push(destination as never);
      setPendingPath(null);
    }
  }, [ready, auth.signedIn, pendingPath]);

  const { colours, type } = display.theme;
  // Every screen stops short of Android's navigation buttons (and of a
  // side bar in landscape), so the last button on a page is never under
  // them. The tabs make their own room, beneath the tab bar.
  const insets = useSafeAreaInsets();

  return (
    <>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerBackground: () => <GradientHeader />,
          headerTintColor: colours.onHeader,
          headerTitleStyle: { fontWeight: "700", fontSize: type.subheading + 1 },
          headerShadowVisible: false,
          headerRight: () => <HeaderControls />,
          contentStyle: {
            backgroundColor: colours.background,
            paddingBottom: insets.bottom,
            paddingLeft: insets.left,
            paddingRight: insets.right,
          },
        }}
      >
        <Stack.Protected guard={auth.signedIn}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false, contentStyle: { backgroundColor: colours.background } }} />
          <Stack.Screen name="news/[slug]" options={{ title: "News" }} />
          <Stack.Screen name="events/[slug]" options={{ title: "Event" }} />
          <Stack.Screen name="announcements" options={{ title: "Announcements" }} />
          <Stack.Screen name="dues" options={{ title: "Dues" }} />
          <Stack.Screen name="directory" options={{ title: "Alumni Directory" }} />
          <Stack.Screen name="library" options={{ title: "Library" }} />
          <Stack.Screen name="elections" options={{ title: "Elections" }} />
          <Stack.Screen name="mentorship/index" options={{ title: "Mentorship" }} />
          <Stack.Screen name="mentorship/[id]" options={{ title: "Conversation" }} />
          <Stack.Screen name="profile" options={{ title: "My details" }} />
          <Stack.Screen name="id-card" options={{ title: "ID card" }} />
          <Stack.Screen name="support/index" options={{ title: "Support" }} />
          <Stack.Screen name="support/new" options={{ title: "Ask for support" }} />
          <Stack.Screen name="barrier-reports/index" options={{ title: "Barriers" }} />
          <Stack.Screen name="barrier-reports/new" options={{ title: "Report a barrier" }} />
          <Stack.Screen name="opportunities/index" options={{ title: "Opportunities" }} />
          <Stack.Screen name="opportunities/new" options={{ title: "Post an opening" }} />
          <Stack.Screen name="messages/index" options={{ title: "Messages" }} />
          <Stack.Screen name="messages/new" options={{ title: "Write to the executive" }} />
          <Stack.Screen name="messages/[id]" options={{ title: "Conversation" }} />
          <Stack.Screen name="executive" options={{ title: "Our executive" }} />
          <Stack.Screen name="checkout" options={{ title: "Payment" }} />
          <Stack.Screen name="account/password" options={{ title: "Change password" }} />
          <Stack.Screen name="account/details" options={{ title: "My details" }} />
          <Stack.Screen name="academic" options={{ title: "Academic record" }} />
          <Stack.Screen name="study-groups" options={{ title: "Study groups" }} />
          <Stack.Screen name="mentors" options={{ title: "Find a mentor" }} />
          <Stack.Screen name="mentoring" options={{ title: "My mentoring" }} />
          <Stack.Screen name="call/[id]" options={{ title: "Call" }} />
          <Stack.Screen name="cv" options={{ title: "CV builder" }} />
          <Stack.Screen name="letters/index" options={{ title: "Letters" }} />
          <Stack.Screen name="letters/[id]" options={{ title: "Letter" }} />
          <Stack.Screen name="nomination" options={{ title: "Stand for election" }} />
          <Stack.Screen name="records" options={{ title: "My records" }} />
          <Stack.Screen name="further-studies" options={{ title: "Further studies" }} />
          <Stack.Screen name="give" options={{ title: "Give" }} />
          <Stack.Screen name="advocacy/index" options={{ title: "Advocacy" }} />
          <Stack.Screen name="advocacy/[id]" options={{ title: "Issue" }} />
          <Stack.Screen name="about" options={{ title: "About ASSN" }} />
          <Stack.Screen name="contact" options={{ title: "Contact us" }} />
          <Stack.Screen name="allies" options={{ title: "Allies" }} />
          <Stack.Screen name="tech" options={{ title: "Tech & tutorials" }} />
          <Stack.Screen name="search" options={{ title: "Search" }} />
          <Stack.Screen name="patron/finances" options={{ title: "Finances" }} />
          <Stack.Screen name="patron/documents" options={{ title: "Documents" }} />
          <Stack.Screen name="patron/insights" options={{ title: "Membership in numbers" }} />
          <Stack.Screen name="patron/broadcasts" options={{ title: "Write to members" }} />
        </Stack.Protected>

        <Stack.Protected guard={!auth.signedIn}>
          <Stack.Screen name="welcome" options={{ title: "ASSN" }} />
          <Stack.Screen name="sign-in" options={{ title: "Sign in" }} />
          <Stack.Screen name="forgot-password" options={{ title: "Forgotten password" }} />
          <Stack.Screen name="join/index" options={{ title: "Join the association" }} />
          <Stack.Screen name="join/student" options={{ title: "Student membership" }} />
          <Stack.Screen name="join/alumni" options={{ title: "Alumni network" }} />
          <Stack.Screen name="join/patron" options={{ title: "Become a patron" }} />
          <Stack.Screen name="join/sent" options={{ title: "Sent", headerBackVisible: false }} />
        </Stack.Protected>
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <DisplayProvider>
        <AuthProvider>
          <ReadingProvider>
            <UpdateGate>
              <Navigation />
            </UpdateGate>
          </ReadingProvider>
        </AuthProvider>
      </DisplayProvider>
    </SafeAreaProvider>
  );
}
