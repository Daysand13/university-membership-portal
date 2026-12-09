import { View } from "react-native";
import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../../src/a11y/preferences";
import { HeaderControls } from "../../src/a11y/A11yControls";
import { GradientHeader } from "../../src/ui/components";
import { spacing } from "../../src/theme";

/**
 * Five tabs, named in words: Home, News, Events, Services, You.
 *
 * Home is the dashboard; Services is everything the association offers;
 * You is the person's account and settings. News and events sit between.
 *
 * No icon-only tabs: this association exists for students with special
 * needs, several of whom read the label rather than recognise a glyph. The
 * icon is decoration and hidden from TalkBack, which reads the word. The
 * chosen tab has a pill behind its icon as well as its colour, so it isn't
 * told by colour alone. The bar grows with the text size, so a larger
 * label is never clipped.
 */

type IconName = React.ComponentProps<typeof Ionicons>["name"];
type IconColour = React.ComponentProps<typeof Ionicons>["color"];

function useIcon() {
  const { colours, dark } = useTheme();
  return function icon(name: IconName, outline: IconName) {
    return function TabIcon({ color, focused }: { color: IconColour; focused: boolean }) {
      return (
        <View
          style={{
            width: 56,
            height: 30,
            borderRadius: 15,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: focused ? (dark ? "rgba(242, 193, 78, 0.16)" : colours.surfacePressed) : "transparent",
          }}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Ionicons name={focused ? name : outline} size={22} color={color} />
        </View>
      );
    };
  };
}

export default function TabsLayout() {
  const { colours, type, highContrast } = useTheme();
  const icon = useIcon();
  // Android draws its own Home / Back / Recents buttons (or the gesture
  // bar) over the bottom of the app. The bar stands on top of them, never
  // under: their height is added below the tabs.
  const insets = useSafeAreaInsets();

  return (
    <Tabs
      screenOptions={{
        headerBackground: () => <GradientHeader />,
        headerTintColor: colours.onHeader,
        headerTitleStyle: { fontWeight: "700", fontSize: type.subheading + 1 },
        headerShadowVisible: false,
        headerRight: () => <HeaderControls />,
        sceneStyle: { backgroundColor: colours.background },
        tabBarActiveTintColor: colours.tabActive,
        tabBarInactiveTintColor: colours.tabInactive,
        tabBarStyle: {
          backgroundColor: colours.tabBar,
          borderTopWidth: highContrast ? 2 : 1,
          borderTopColor: highContrast ? colours.tabInactive : colours.line,
          height: 64 + type.tiny * 1.6 + insets.bottom,
          paddingTop: spacing.sm,
          paddingBottom: spacing.md + insets.bottom,
          paddingLeft: insets.left,
          paddingRight: insets.right,
          elevation: 12,
          shadowColor: "#14153D",
          shadowOpacity: 0.08,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: -4 },
        },
        tabBarLabelStyle: { fontSize: type.tiny, fontWeight: "700", marginTop: 2 },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Home",
          headerTitle: "ASSN",
          // Solid, so the bar runs straight on into the hero beneath it.
          headerBackground: () => <View style={{ flex: 1, backgroundColor: colours.headerFrom }} />,
          tabBarIcon: icon("home", "home-outline"),
        }}
      />
      <Tabs.Screen name="news" options={{ title: "News", tabBarIcon: icon("newspaper", "newspaper-outline") }} />
      <Tabs.Screen name="events" options={{ title: "Events", tabBarIcon: icon("calendar", "calendar-outline") }} />
      <Tabs.Screen name="services" options={{ title: "Services", tabBarIcon: icon("apps", "apps-outline") }} />
      <Tabs.Screen name="you" options={{ title: "You", tabBarIcon: icon("person-circle", "person-circle-outline") }} />
    </Tabs>
  );
}
