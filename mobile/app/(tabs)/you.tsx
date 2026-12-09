import { useState } from "react";
import { ScrollView, View } from "react-native";
import { router } from "expo-router";
import * as Application from "expo-application";
import { useAuth } from "../../src/auth/AuthContext";
import { registerForPush, updatePushPreferences } from "../../src/push/register";
import { makeStyles } from "../../src/a11y/preferences";
import { ReadableScreen } from "../../src/a11y/reading";
import { DisplaySheet, SwitchRow } from "../../src/a11y/A11yControls";
import { Avatar, HeroCard, ListGroup, ListRow, SectionHeader, StatusPill } from "../../src/ui/kit";
import { Button, Card, Loading } from "../../src/ui/components";
import { Text } from "../../src/ui/Text";
import { SITE_URL, ENVIRONMENT, IS_PRODUCTION } from "../../src/config";
import { spacing } from "../../src/theme";

/**
 * The person's own corner: their details and password, how the app looks
 * and sounds, what it notifies them about, and the way out. (Switching
 * portal is on the dashboard, where it shows whose portal is open.)
 *
 * Display settings are also in the header of every screen, but somebody
 * looking for them comes here, so they are here too. Notifications next,
 * so somebody who finds the app noisy can turn it down in two taps instead
 * of uninstalling it.
 */

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.colours.background },
  body: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.md },
  who: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  whoText: { flex: 1, gap: 2 },
  name: { fontSize: t.type.heading, fontWeight: "800", color: t.colours.onHeader, lineHeight: t.type.heading * 1.3 },
  detail: { fontSize: t.type.small, color: t.colours.onHeader, opacity: 0.92 },
  muted: { fontSize: t.type.small, color: t.colours.muted, lineHeight: t.type.small * 1.5 },
  footer: { paddingTop: spacing.lg, gap: spacing.xs, alignItems: "center" },
  environment: { fontSize: t.type.tiny, fontWeight: "700", color: t.colours.warning },
}));

export default function YouScreen() {
  const styles = useStyles();
  const { signOut, identity, me } = useAuth();
  const [displayOpen, setDisplayOpen] = useState(false);
  const [news, setNews] = useState(true);
  const [events, setEvents] = useState(true);
  const [announcements, setAnnouncements] = useState(true);
  const [saving, setSaving] = useState(false);

  if (!identity) {
    return (
      <ReadableScreen>
        <View style={styles.screen}>
          <Loading what="your details" />
        </View>
      </ReadableScreen>
    );
  }

  const change = async (next: { news?: boolean; events?: boolean; announcements?: boolean }) => {
    if (saving) return;
    setSaving(true);
    try {
      await registerForPush();
      await updatePushPreferences({ news, events, announcements, ...next });
    } catch {
      // Not worth an error screen: the switch shows what they asked for,
      // and the next change will try again.
    } finally {
      setSaving(false);
    }
  };

  const toggle = (set: (on: boolean) => void, key: "news" | "events" | "announcements") => (on: boolean) => {
    set(on);
    void change({ [key]: on });
  };

  const audience = identity.audience;
  const email = me?.profile.email;
  const photoUrl = me && "photoUrl" in me.profile ? me.profile.photoUrl : null;

  return (
    <ReadableScreen>
      <ScrollView style={styles.screen} contentContainerStyle={styles.body}>
        <HeroCard>
          <View style={styles.who}>
            <Avatar name={identity.name} photoUrl={photoUrl} size={72} onDark />
            <View style={styles.whoText}>
              <Text accessibilityRole="header" style={styles.name}>
                {identity.name}
              </Text>
              {email ? <Text style={styles.detail}>{email}</Text> : null}
              {me?.audience === "MEMBER" ? <Text style={styles.detail}>Index number {me.profile.indexNumber}</Text> : null}
            </View>
          </View>
          <StatusPill label={identity.label} tone="gold" icon="shield-checkmark" />
        </HeroCard>


        <SectionHeader title="Your account" />
        <ListGroup>
          <ListRow
            icon="person-circle"
            tone="purple"
            title="My details"
            subtitle={audience === "MEMBER" ? "Your record and contact details" : audience === "ALUMNI" ? "Your details, your work and the directory" : "Your details as a patron"}
            onPress={() => router.push("/profile")}
          />
          <ListRow icon="key" tone="orange" title="Change password" onPress={() => router.push("/account/password")} />
        </ListGroup>

        <SectionHeader title="Display and reading" />
        <ListGroup>
          <ListRow
            icon="text"
            tone="teal"
            title="Display settings"
            subtitle="Text size, high contrast and dark mode. Read Aloud is the speaker button at the top of every screen."
            onPress={() => setDisplayOpen(true)}
          />
        </ListGroup>
        <DisplaySheet open={displayOpen} onClose={() => setDisplayOpen(false)} />

        <SectionHeader title="Notifications on this phone" />
        <Card>
          <SwitchRow label="News" hint="When the association publishes an article." value={news} onChange={toggle(setNews, "news")} />
          <SwitchRow label="Events" hint="When an event is announced, or its date changes." value={events} onChange={toggle(setEvents, "events")} />
          <SwitchRow
            label="Announcements"
            hint="When the association sends you something."
            value={announcements}
            onChange={toggle(setAnnouncements, "announcements")}
          />
        </Card>

        <Button label="Sign out" variant="outline" onPress={() => void signOut()} />

        <View style={styles.footer}>
          <Text style={styles.muted}>
            ASSN {Application.nativeApplicationVersion ?? "1.0.0"} (build {Application.nativeBuildVersion ?? "?"})
          </Text>
          {/* A tester must never have to wonder which build they are holding. */}
          {!IS_PRODUCTION && (
            <Text style={styles.environment}>
              {ENVIRONMENT.toUpperCase()} BUILD · {SITE_URL}
            </Text>
          )}
        </View>
      </ScrollView>
    </ReadableScreen>
  );
}
