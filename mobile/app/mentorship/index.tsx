import { View } from "react-native";
import { router } from "expo-router";
import { useApi, useRefreshOnReturn } from "../../src/data/useApi";
import { useAuth } from "../../src/auth/AuthContext";
import type { MentorshipList } from "../../src/api/types";
import { makeStyles } from "../../src/a11y/preferences";
import { Badge, Button, Card, Empty, Heading, Loading, Problem, Screen } from "../../src/ui/components";
import { Text } from "../../src/ui/Text";
import { Avatar } from "../../src/ui/kit";
import { spacing } from "../../src/theme";

const when = new Intl.DateTimeFormat("en-GH", {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Africa/Accra",
});

const STATUS: Record<string, string> = {
  REQUESTED: "Waiting for an answer",
  ACTIVE: "Active",
  DECLINED: "Declined",
  ENDED: "Ended",
};

/**
 * A student's mentors, or a mentor's students. Nothing cached: it names
 * people and what they are talking about.
 */

const useStyles = makeStyles((t) => ({
  name: { fontSize: t.type.subheading, fontWeight: "700", color: t.colours.heading },
  person: { flexDirection: "row", gap: spacing.md, alignItems: "flex-start" },
  personText: { flex: 1, gap: spacing.xs },
  muted: { fontSize: t.type.small, color: t.colours.muted, lineHeight: t.type.small * 1.5 },
}));

export default function MentorshipListScreen() {
  const styles = useStyles();
  const { identity } = useAuth();
  const allowed = identity?.audience === "MEMBER" || identity?.audience === "ALUMNI";
  const { data, error, loading, refresh } = useApi<MentorshipList>("/mentorship", { enabled: allowed });
  useRefreshOnReturn(refresh);

  if (!allowed) {
    return (
      <Screen>
        <Empty title="Mentorship is for students and graduates" />
      </Screen>
    );
  }
  if (loading) {
    return (
      <Screen>
        <Loading what="your mentorships" />
      </Screen>
    );
  }
  if (error || !data) {
    return (
      <Screen>
        <Problem message={error ?? "We couldn't load your mentorships."} onRetry={refresh} />
      </Screen>
    );
  }

  const student = data.side === "student";
  return (
    <Screen scroll>
      <Heading>{student ? "Your mentors" : "Your students"}</Heading>

      {student ? (
        <Button
          label={data.mentorships.length === 0 ? "Find a mentor" : "Find another mentor"}
          variant={data.mentorships.length === 0 ? "primary" : "outline"}
          onPress={() => router.push("/mentors")}
          accessibilityHint="Read about graduates who mentor, and ask one"
        />
      ) : (
        <Button
          label="My mentoring settings"
          variant="outline"
          onPress={() => router.push("/mentoring")}
          accessibilityHint="Whether you take students, how many, and when you're free"
        />
      )}

      {data.mentorships.length === 0 ? (
        <Empty
          title={student ? "No mentor yet" : "No students yet"}
          description={
            student
              ? "Find a mentor lets you read about each graduate who mentors, and ask one."
              : "When a student asks you to mentor them, the request appears here for you to answer."
          }
        />
      ) : (
        data.mentorships.map((item) => {
          const parts = [
            item.otherName,
            STATUS[item.status] ?? item.status,
            item.otherIsInCall ? "in a call now, waiting for you" : null,
            item.unread ? "new messages" : null,
            item.nextSession ? `next session ${when.format(new Date(item.nextSession.scheduledFor))}` : null,
          ].filter(Boolean);
          return (
            <Card
              key={item.id}
              onPress={() => router.push(`/mentorship/${item.id}`)}
              accessibilityLabel={parts.join(". ")}
              accessibilityHint="Opens the conversation."
            >
              <View style={styles.person}>
                <Avatar name={item.otherName} photoUrl={item.otherPhotoUrl} size={60} />
                <View style={styles.personText}>
                  <Text style={styles.name}>{item.otherName}</Text>
                  {item.otherDetail ? <Text style={styles.muted}>{item.otherDetail}</Text> : null}
                  <Badge label={STATUS[item.status] ?? item.status} tone={item.status === "ACTIVE" ? "good" : "neutral"} />
                  {item.otherIsInCall && <Badge label="In a call now, waiting for you" tone="warn" />}
                  {item.unread && <Badge label="New messages" tone="warn" />}
                  {item.nextSession && (
                    <Text style={styles.muted}>Next session: {when.format(new Date(item.nextSession.scheduledFor))}</Text>
                  )}
                </View>
              </View>
            </Card>
          );
        })
      )}

    </Screen>
  );
}
