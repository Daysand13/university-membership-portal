import { RefreshControl, ScrollView, View } from "react-native";
import { makeStyles, useTheme } from "../src/a11y/preferences";
import { ReadableScreen } from "../src/a11y/reading";
import { useApi } from "../src/data/useApi";
import type { Team, TeamPerson } from "../src/api/types";
import { Avatar, SectionHeader } from "../src/ui/kit";
import { Empty, Loading, OfflineNotice, Problem } from "../src/ui/components";
import { Text } from "../src/ui/Text";
import { radius, spacing } from "../src/theme";

/**
 * The people who run the association, and the patrons who back it: the
 * same people, photos and words as the About page.
 */

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.colours.background },
  body: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.md },
  intro: { fontSize: t.type.body, color: t.colours.muted, lineHeight: t.type.body * 1.5 },
  card: {
    flexDirection: "row",
    gap: spacing.md,
    backgroundColor: t.colours.surface,
    borderRadius: radius.lg,
    borderWidth: t.border,
    borderColor: t.colours.line,
    padding: spacing.lg,
    ...t.shadow.card,
  },
  text: { flex: 1, gap: 2 },
  name: { fontSize: t.type.subheading + 1, fontWeight: "800", color: t.colours.heading, lineHeight: (t.type.subheading + 1) * 1.3 },
  role: { fontSize: t.type.small, fontWeight: "700", color: t.colours.accentText, textTransform: "uppercase", letterSpacing: 0.6 },
  bio: { fontSize: t.type.body, color: t.colours.ink, lineHeight: t.type.body * 1.5, marginTop: spacing.xs },
}));

function Person({ person }: { person: TeamPerson }) {
  const styles = useStyles();
  return (
    <View style={styles.card}>
      <Avatar name={person.name} photoUrl={person.photoUrl} size={76} />
      <View style={styles.text}>
        <Text style={styles.role}>{person.position}</Text>
        <Text accessibilityRole="header" style={styles.name}>
          {person.name}
        </Text>
        {person.bio ? <Text style={styles.bio}>{person.bio}</Text> : null}
      </View>
    </View>
  );
}

export default function ExecutiveScreen() {
  const styles = useStyles();
  const theme = useTheme();
  const { data, error, loading, refreshing, fromCache, refresh } = useApi<Team>("/team", { cacheKey: "team" });

  if (loading) {
    return (
      <ReadableScreen>
        <View style={styles.screen}>
          <Loading what="the executive" />
        </View>
      </ReadableScreen>
    );
  }
  if (error && !data) {
    return (
      <ReadableScreen>
        <View style={styles.screen}>
          <Problem message={error} onRetry={refresh} />
        </View>
      </ReadableScreen>
    );
  }

  return (
    <ReadableScreen>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.body}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.colours.accentText} />}
      >
        {fromCache && <OfflineNotice />}
        <Text style={styles.intro}>The people who run the association for you, and the patrons who stand behind it.</Text>

        <SectionHeader title="The executive" />
        {data && data.leadership.length > 0 ? (
          data.leadership.map((person) => <Person key={person.id} person={person} />)
        ) : (
          <Empty title="Not listed yet" description="The executive will appear here once the association lists them." />
        )}

        {data && data.patrons.length > 0 && (
          <>
            <SectionHeader title="Our patrons" />
            {data.patrons.map((person) => (
              <Person key={person.id} person={person} />
            ))}
          </>
        )}
      </ScrollView>
    </ReadableScreen>
  );
}
