import { useState } from "react";
import { ActivityIndicator, Alert, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../auth/AuthContext";
import { makeStyles, useTheme } from "../a11y/preferences";
import type { Portal } from "../api/types";
import { radius, spacing } from "../theme";
import { Avatar, ListGroup, ListRow, StatusPill, Touchable } from "./kit";
import { Text } from "./Text";

/**
 * Moving between the portals a person holds - a student who is also a
 * graduate, say - without signing in again. The server allows only the
 * portals the person proved when they signed in on this phone (or the other
 * record of the same account), and says which they are in /me.
 */

const useStyles = makeStyles((t) => ({
  heroSwitch: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    minHeight: 56,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: "rgba(255, 255, 255, 0.1)",
    borderWidth: 1.5,
    borderColor: "rgba(242, 193, 78, 0.55)",
  },
  heroSwitchPressed: { backgroundColor: "rgba(255, 255, 255, 0.18)" },
  heroText: { flex: 1, gap: 1 },
  heroTitle: { fontSize: t.type.body, fontWeight: "800", color: t.colours.onHeader },
  heroSub: { fontSize: t.type.small, color: t.colours.onHeader, opacity: 0.9 },
}));

function useSwitch() {
  const { switchPortal } = useAuth();
  const [busy, setBusy] = useState<Portal["audience"] | null>(null);
  const go = async (portal: Portal) => {
    if (busy) return;
    setBusy(portal.audience);
    try {
      await switchPortal(portal.audience);
      router.navigate("/");
    } catch (err) {
      Alert.alert("Couldn't switch", err instanceof Error ? err.message : "Please try again.");
    } finally {
      setBusy(null);
    }
  };
  return { busy, go };
}

/** The other portals, as a button each on the navy welcome card. Nothing if there are none. */
export function HeroPortalSwitch() {
  const styles = useStyles();
  const { colours } = useTheme();
  const { identity, me } = useAuth();
  const { busy, go } = useSwitch();
  const others = (me?.portals ?? []).filter((p) => p.audience !== identity?.audience);
  if (others.length === 0) return null;

  return (
    <View style={{ gap: spacing.sm }}>
      {others.map((portal) => (
        <Touchable
          key={portal.audience}
          label={`Switch to the ${portal.label}`}
          hint="No need to sign in again"
          onPress={() => void go(portal)}
          style={({ pressed }) => [styles.heroSwitch, pressed && styles.heroSwitchPressed]}
        >
          <Avatar name={portal.name} photoUrl={portal.photoUrl} size={36} onDark />
          <View style={styles.heroText}>
            <Text style={styles.heroTitle}>Switch to {portal.label}</Text>
            <Text style={styles.heroSub}>You&apos;re also {portal.audience === "ALUMNI" ? "a graduate" : portal.audience === "MEMBER" ? "a student" : "a patron"}. No need to sign in again.</Text>
          </View>
          {busy === portal.audience ? (
            <ActivityIndicator color={colours.gold} />
          ) : (
            <Ionicons name="swap-horizontal" size={22} color={colours.gold} accessibilityElementsHidden importantForAccessibility="no" />
          )}
        </Touchable>
      ))}
    </View>
  );
}

/** Every portal the person holds, the current one marked: for the You tab. Nothing if there is only one. */
export function PortalList() {
  const { identity, me } = useAuth();
  const { colours } = useTheme();
  const { busy, go } = useSwitch();
  const portals = me?.portals ?? [];
  if (portals.length < 2) return null;

  return (
    <ListGroup>
      {portals.map((portal) => {
        const current = portal.audience === identity?.audience;
        return (
          <ListRow
            key={portal.audience}
            leading={<Avatar name={portal.name} photoUrl={portal.photoUrl} size={44} />}
            title={portal.label}
            subtitle={current ? "You're using this one now" : "Switch without signing in again"}
            onPress={current ? undefined : () => void go(portal)}
            trailing={
              current ? (
                <StatusPill label="In use" tone="good" icon="checkmark-circle" />
              ) : busy === portal.audience ? (
                <ActivityIndicator color={colours.accentText} />
              ) : undefined
            }
          />
        );
      })}
    </ListGroup>
  );
}
