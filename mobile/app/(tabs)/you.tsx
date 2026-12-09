import { useState } from "react";
import { Alert, Linking, ScrollView, View } from "react-native";
import { router } from "expo-router";
import * as Application from "expo-application";
import { useAuth } from "../../src/auth/AuthContext";
import { registerForPush, updatePushPreferences } from "../../src/push/register";
import { makeStyles } from "../../src/a11y/preferences";
import { ReadableScreen } from "../../src/a11y/reading";
import { DisplaySheet, SwitchRow } from "../../src/a11y/A11yControls";
import { openWebPage } from "../../src/services/open";
import { api } from "../../src/api/client";
import { PortalList } from "../../src/ui/PortalSwitch";
import { Avatar, HeroCard, ListGroup, ListRow, SectionHeader, StatusPill } from "../../src/ui/kit";
import { Button, Card, Loading } from "../../src/ui/components";
import { Text } from "../../src/ui/Text";
import { SITE_URL, ENVIRONMENT, IS_PRODUCTION } from "../../src/config";
import { spacing } from "../../src/theme";

/**
 * The person's own corner: their card, their account, how the app looks
 * and sounds, what it notifies them about, and the way out.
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
  const hasOtherPortals = (me?.portals?.length ?? 0) > 1;

  // The website in the phone's own browser, already signed in, through the
  // same one-time pass the pages inside the app use.
  const openSiteInBrowser = async () => {
    try {
      const home = audience === "MEMBER" ? "/membership/dashboard" : audience === "ALUMNI" ? "/alumni/dashboard" : "/patrons/dashboard";
      const reply = await api.post<{ url: string }>("/web-session", { path: home });
      await Linking.openURL(reply.url);
    } catch (err) {
      Alert.alert("Couldn't open the website", err instanceof Error ? err.message : "Please try again.");
    }
  };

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

        {hasOtherPortals && (
          <>
            <SectionHeader title="Your portals" />
            <PortalList />
          </>
        )}

        <SectionHeader title="Your account" />
        <ListGroup>
          {audience === "MEMBER" && (
            <ListRow icon="person-circle" tone="purple" title="My profile" subtitle="Your record and contact details" onPress={() => router.push("/profile")} />
          )}
          {audience === "MEMBER" && (
            <ListRow icon="card" tone="blue" title="ID card" subtitle="Works with no signal" onPress={() => router.push("/id-card")} />
          )}
          {audience === "MEMBER" && (
            <ListRow icon="wallet" tone="green" title="Dues" subtitle="This year's dues and receipts" onPress={() => router.push("/dues")} />
          )}
          {audience === "MEMBER" && (
            <ListRow
              icon="key"
              tone="orange"
              title="Change password"
              onPress={() => openWebPage("/membership/dashboard/change-password", "Change password")}
            />
          )}
          {audience === "ALUMNI" && (
            <ListRow
              icon="person-circle"
              tone="purple"
              title="My profile"
              subtitle="Your details, work and directory listing"
              onPress={() => openWebPage("/alumni/profile", "My profile")}
            />
          )}
          {audience === "ALUMNI" && (
            <ListRow
              icon="key"
              tone="orange"
              title="Change password"
              subtitle="On your profile page"
              onPress={() => openWebPage("/alumni/profile", "My profile")}
            />
          )}
          {audience === "PATRON" && (
            <ListRow
              icon="person-circle"
              tone="purple"
              title="My account"
              subtitle="Your details as a patron"
              onPress={() => openWebPage("/patrons/dashboard/account", "My account")}
            />
          )}
          <ListRow icon="megaphone" tone="rose" title="Announcements" onPress={() => router.push("/announcements")} />
        </ListGroup>

        <SectionHeader title="Display and reading" />
        <ListGroup>
          <ListRow
            icon="text"
            tone="teal"
            title="Display settings"
            subtitle="Text size, high contrast and dark mode"
            onPress={() => setDisplayOpen(true)}
          />
          <ListRow
            icon="volume-high"
            tone="purple"
            title="Read Aloud"
            subtitle="The speaker button at the top of every screen reads it to you. Press it again to stop."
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

        <SectionHeader title="Help" />
        <ListGroup>
          <ListRow icon="call" tone="green" title="Contact the association" onPress={() => openWebPage("/contact", "Contact us")} />
          <ListRow icon="information-circle" tone="blue" title="About ASSN" onPress={() => openWebPage("/about", "About ASSN")} />
          <ListRow
            icon="globe"
            tone="teal"
            title="Open the website in your browser"
            subtitle="Already signed in"
            onPress={() => void openSiteInBrowser()}
          />
        </ListGroup>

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
