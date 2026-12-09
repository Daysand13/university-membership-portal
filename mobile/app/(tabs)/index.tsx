import { useCallback } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { router } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../src/auth/AuthContext";
import { makeStyles, useTheme } from "../../src/a11y/preferences";
import { ReadableScreen } from "../../src/a11y/reading";
import { useApi, useRefreshOnReturn } from "../../src/data/useApi";
import type { Announcement, DuesSummary, EventSummary, NewsSummary, Paged, Team } from "../../src/api/types";
import { HeroPortalSwitch } from "../../src/ui/PortalSwitch";
import { hrefFor, quickActionsFor } from "../../src/services/catalog";
import {
  Avatar,
  DateBlock,
  ListGroup,
  ListRow,
  PersonTile,
  SectionHeader,
  StatusPill,
  Tile,
  TileGrid,
  Touchable,
  tileWidth,
  useColumns,
  type IconName,
} from "../../src/ui/kit";
import { Card, CoverImage, Loading, OfflineNotice } from "../../src/ui/components";
import { Text } from "../../src/ui/Text";
import { radius, spacing } from "../../src/theme";

/**
 * The dashboard: what somebody opens the app for.
 *
 * Who they are and where they stand (the navy hero), the nine things they
 * do most (the tiles), then what's happening - events, news, and what the
 * association has sent. Each thing has one way in from here: the tiles
 * aren't repeated as hero buttons or a row of numbers, and Services is in
 * the tab bar, so it isn't repeated at the foot either.
 *
 * It is one long scroll with headings, so TalkBack can jump section to
 * section, and nothing scrolls sideways.
 */

const newsDate = new Intl.DateTimeFormat("en-GH", { day: "numeric", month: "long" });
const eventWhen = new Intl.DateTimeFormat("en-GH", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.colours.background },
  hero: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.xxl + spacing.xl,
    borderBottomLeftRadius: radius.xl + 8,
    borderBottomRightRadius: radius.xl + 8,
    gap: spacing.md,
    overflow: "hidden",
  },
  heroRing: {
    position: "absolute",
    width: 240,
    height: 240,
    borderRadius: 120,
    borderWidth: 30,
    borderColor: "rgba(242, 193, 78, 0.14)",
    right: -80,
    top: -90,
  },
  heroTop: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  heroNames: { flex: 1, gap: 2 },
  greeting: { fontSize: t.type.small, fontWeight: "700", color: t.colours.gold, letterSpacing: 0.3 },
  name: { fontSize: t.type.title, fontWeight: "800", color: t.colours.onHeader, lineHeight: t.type.title * 1.25 },
  role: { fontSize: t.type.small, color: t.colours.onHeader, opacity: 0.92, lineHeight: t.type.small * 1.45 },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  body: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.md, marginTop: -(spacing.xxl + spacing.sm) },
  panel: {
    backgroundColor: t.colours.surface,
    borderRadius: radius.xl,
    borderWidth: t.border,
    borderColor: t.colours.line,
    padding: spacing.md,
    gap: spacing.sm,
    ...t.shadow.card,
  },
  panelHeader: { flexDirection: "row", alignItems: "center", minHeight: 40, paddingHorizontal: spacing.xs },
  panelTitle: { fontSize: t.type.subheading, fontWeight: "800", color: t.colours.heading },
  alert: {
    flexDirection: "row",
    gap: spacing.md,
    alignItems: "center",
    backgroundColor: t.colours.warningBg,
    borderRadius: radius.lg,
    borderWidth: t.border,
    borderColor: t.colours.warning,
    padding: spacing.md,
  },
  alertText: { flex: 1, gap: 2 },
  alertTitle: { fontSize: t.type.body, fontWeight: "800", color: t.colours.warning },
  alertBody: { fontSize: t.type.small, color: t.colours.warning, lineHeight: t.type.small * 1.45 },
  newsTitle: { fontSize: t.type.subheading + 1, fontWeight: "800", color: t.colours.heading, lineHeight: (t.type.subheading + 1) * 1.3 },
  newsMeta: { fontSize: t.type.small, color: t.colours.muted },
  newsExcerpt: { fontSize: t.type.body, color: t.colours.ink, lineHeight: t.type.body * 1.5 },
  quiet: { fontSize: t.type.small, color: t.colours.muted, paddingHorizontal: spacing.xs, lineHeight: t.type.small * 1.5 },
}));

function greeting(now = new Date()): string {
  const hour = now.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

/**
 * Keyed by who is signed in, so switching portal starts the dashboard
 * afresh: one portal's announcements and dues are not the other's.
 */
export default function HomeScreen() {
  const { identity } = useAuth();
  return <Dashboard key={identity ? `${identity.audience}:${identity.id}` : "nobody"} />;
}

function Dashboard() {
  const styles = useStyles();
  const theme = useTheme();
  const { identity, me, refreshMe } = useAuth();
  const columns = useColumns(3);
  // Two faces across; one at the largest text, so a name is never squeezed.
  const peopleColumns = theme.textSize === "larger" ? 1 : 2;
  const isMember = identity?.audience === "MEMBER";

  const events = useApi<{ events: EventSummary[] } & Paged>("/events?when=upcoming&pageSize=3", { cacheKey: "home-events" });
  const news = useApi<{ news: NewsSummary[] } & Paged>("/news?pageSize=3", { cacheKey: "home-news" });
  const notices = useApi<{ announcements: Announcement[] }>("/announcements", { enabled: Boolean(identity) });
  const dues = useApi<DuesSummary>("/dues", { enabled: isMember });
  const team = useApi<Team>("/team", { cacheKey: "team" });

  const refreshAll = useCallback(async () => {
    await Promise.all([events.refresh(), news.refresh(), notices.refresh(), team.refresh(), isMember ? dues.refresh() : null, refreshMe()]);
  }, [events.refresh, news.refresh, notices.refresh, team.refresh, dues.refresh, isMember, refreshMe]);
  useRefreshOnReturn(refreshAll);

  if (!identity) {
    return (
      <ReadableScreen>
        <View style={styles.screen}>
          <Loading what="your details" />
        </View>
      </ReadableScreen>
    );
  }

  const audience = identity.audience;
  const quick = quickActionsFor(audience);
  const firstName = identity.name.trim().split(/\s+/)[0] ?? "";

  let role = identity.label;
  if (me?.audience === "MEMBER") role = `${me.profile.programme} · ${me.profile.level}`;
  if (me?.audience === "ALUMNI") role = `${me.profile.programme} · Class of ${me.profile.graduationYear}`;
  if (me?.audience === "PATRON") role = [me.profile.occupation, me.profile.organization].filter(Boolean).join(" · ");

  const upcoming = events.data?.events ?? [];
  const latest = news.data?.news ?? [];
  const announcements = (notices.data?.announcements ?? []).slice(0, 2);
  const duesPaid = dues.data?.paid;
  const photoUrl = me && "photoUrl" in me.profile ? me.profile.photoUrl : null;
  const executive = (team.data?.leadership ?? []).slice(0, 4);
  const refreshing = events.refreshing || news.refreshing || notices.refreshing || dues.refreshing;

  return (
    <ReadableScreen>
      <ScrollView
        style={styles.screen}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refreshAll()} tintColor={theme.colours.accentText} />}
      >
        {(events.fromCache || news.fromCache) && <OfflineNotice />}

        <LinearGradient colors={[theme.colours.headerFrom, theme.colours.headerTo]} style={styles.hero}>
          <View style={styles.heroRing} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no" />
          <View style={styles.heroTop}>
            <Avatar name={identity.name} photoUrl={photoUrl} size={68} onDark />
            <View style={styles.heroNames}>
              <Text style={styles.greeting}>{greeting()}</Text>
              <Text accessibilityRole="header" style={styles.name}>
                {firstName || identity.name}
              </Text>
              <Text style={styles.role}>{role}</Text>
            </View>
          </View>

          <View style={styles.pills}>
            <StatusPill label={identity.label} tone="gold" icon="shield-checkmark" />
            {isMember && duesPaid === true && <StatusPill label="Dues paid" tone="good" icon="checkmark-circle" />}
            {isMember && duesPaid === false && <StatusPill label="Dues not paid" tone="warn" icon="alert-circle" />}
            {me?.audience === "ALUMNI" && me.profile.willingToMentor && <StatusPill label="Mentor" tone="good" icon="people" />}
          </View>


          <HeroPortalSwitch />
        </LinearGradient>

        <View style={styles.body}>
          <View style={styles.panel}>
            <View style={styles.panelHeader}>
              <Text accessibilityRole="header" style={styles.panelTitle}>
                Quick actions
              </Text>
            </View>
            <TileGrid>
              {quick.map((service) => (
                <Tile
                  key={service.id}
                  icon={service.icon as IconName}
                  tone={service.tone}
                  label={service.title}
                  description={service.description}
                  width={tileWidth(columns)}
                  onPress={() => router.push(hrefFor(service) as never)}
                />
              ))}
            </TileGrid>
          </View>

          {me?.audience === "MEMBER" && me.profile.mustChangePassword && (
            <Touchable
              label="Set your own password. You're still using the one you were given."
              hint="Opens Change password"
              onPress={() => router.push("/account/password")}
              style={styles.alert}
            >
              <Ionicons name="key" size={24} color={theme.colours.warning} accessibilityElementsHidden importantForAccessibility="no" />
              <View style={styles.alertText}>
                <Text style={styles.alertTitle}>Set your own password</Text>
                <Text style={styles.alertBody}>You&apos;re still using the one you were given. Tap to change it.</Text>
              </View>
            </Touchable>
          )}


          <SectionHeader title="Coming up" action="See all" onAction={() => router.push("/events")} />
          {events.loading && !events.data ? (
            <Loading what="events" />
          ) : upcoming.length === 0 ? (
            <Text style={styles.quiet}>Nothing on the calendar yet. New events appear here as soon as they&apos;re announced.</Text>
          ) : (
            <ListGroup>
              {upcoming.map((event) => (
                <ListRow
                  key={event.id}
                  leading={<DateBlock date={new Date(event.startDate)} />}
                  title={event.title}
                  subtitle={`${eventWhen.format(new Date(event.startDate))} · ${event.venue}`}
                  onPress={() => router.push(`/events/${event.slug}`)}
                />
              ))}
            </ListGroup>
          )}

          <SectionHeader title="Latest news" action="See all" onAction={() => router.push("/news")} />
          {news.loading && !news.data ? (
            <Loading what="news" />
          ) : latest.length === 0 ? (
            <Text style={styles.quiet}>No news yet.</Text>
          ) : (
            <>
              <Card
                onPress={() => router.push(`/news/${latest[0].slug}`)}
                accessibilityLabel={`${latest[0].title}. ${latest[0].publishedAt ? newsDate.format(new Date(latest[0].publishedAt)) : ""}`}
                accessibilityHint="Opens the full article"
              >
                <CoverImage url={latest[0].coverImageUrl} />
                <Text style={styles.newsTitle}>{latest[0].title}</Text>
                {latest[0].excerpt ? (
                  <Text style={styles.newsExcerpt} numberOfLines={2}>
                    {latest[0].excerpt}
                  </Text>
                ) : null}
                <Text style={styles.newsMeta}>
                  {latest[0].publishedAt ? newsDate.format(new Date(latest[0].publishedAt)) : ""}
                  {latest[0].category ? ` · ${latest[0].category}` : ""}
                </Text>
              </Card>
              {latest.length > 1 && (
                <ListGroup>
                  {latest.slice(1).map((article) => (
                    <ListRow
                      key={article.id}
                      icon="newspaper"
                      tone="blue"
                      title={article.title}
                      subtitle={article.publishedAt ? newsDate.format(new Date(article.publishedAt)) : undefined}
                      onPress={() => router.push(`/news/${article.slug}`)}
                    />
                  ))}
                </ListGroup>
              )}
            </>
          )}

          <SectionHeader title="From the association" action="See all" onAction={() => router.push("/announcements")} />
          {notices.loading && !notices.data ? (
            <Loading what="announcements" />
          ) : announcements.length === 0 ? (
            <Text style={styles.quiet}>Nothing sent to you yet.</Text>
          ) : (
            <ListGroup>
              {announcements.map((notice) => (
                <ListRow
                  key={notice.id}
                  icon="megaphone"
                  tone="rose"
                  title={notice.subject}
                  subtitle={[notice.authorName, notice.sentAt ? newsDate.format(new Date(notice.sentAt)) : null].filter(Boolean).join(" · ")}
                  onPress={() => router.push("/announcements")}
                />
              ))}
            </ListGroup>
          )}

          {executive.length > 0 && (
            <>
              <SectionHeader title="Your executive" action="See all" onAction={() => router.push("/executive")} />
              <TileGrid>
                {executive.map((person) => (
                  <PersonTile
                    key={person.id}
                    name={person.name}
                    role={person.position}
                    photoUrl={person.photoUrl}
                    width={tileWidth(peopleColumns)}
                    onPress={() => router.push("/executive")}
                  />
                ))}
              </TileGrid>
            </>
          )}

        </View>
      </ScrollView>
    </ReadableScreen>
  );
}
