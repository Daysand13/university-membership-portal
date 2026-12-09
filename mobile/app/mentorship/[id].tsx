import { useState } from "react";
import { KeyboardAvoidingView, Platform, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useApi } from "../../src/data/useApi";
import { api, ApiError } from "../../src/api/client";
import type { MentorshipDetail } from "../../src/api/types";
import { makeStyles } from "../../src/a11y/preferences";
import { Badge, Body, Button, Card, Heading, Loading, Problem, Screen, SectionLabel } from "../../src/ui/components";
import { DateField, FormAlert, SelectField, TextField } from "../../src/ui/form";
import { Text } from "../../src/ui/Text";
import { openWebPage } from "../../src/services/open";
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

/** Seven in the morning to nine at night, said the way people say them. */
const HOURS = Array.from({ length: 15 }, (_, i) => {
  const h = i + 7;
  return { value: String(h).padStart(2, "0"), label: h === 12 ? "12 noon" : h < 12 ? `${h} am` : `${h - 12} pm` };
});
const MINUTES = ["00", "15", "30", "45"].map((m) => ({ value: m, label: m === "00" ? "on the hour" : `${m} past` }));

/**
 * One mentorship: the conversation, the sessions, the calls.
 *
 * Messages read as a list in order, each saying who wrote it and when, so
 * TalkBack reads a conversation rather than a scatter of bubbles. Calls
 * open on the website, where the meeting runs — with voice only as an
 * option and nothing recorded — and the other side is told you're calling.
 */

const useStyles = makeStyles((t) => ({
  muted: { fontSize: t.type.small, color: t.colours.muted, lineHeight: t.type.small * 1.5 },
  who: { fontSize: t.type.small, fontWeight: "700", color: t.colours.muted },
  body: { fontSize: t.type.body, color: t.colours.ink, lineHeight: t.type.body * 1.5 },
  mine: { borderLeftWidth: 4, borderLeftColor: t.colours.button },
  profile: { flexDirection: "row", alignItems: "center", gap: spacing.lg },
  profileText: { flex: 1, gap: 2 },
  whoRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  theirs: { borderLeftWidth: 4, borderLeftColor: t.colours.lineStrong },
  callBox: { gap: spacing.sm },
}));

export default function MentorshipScreen() {
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, loading, refresh } = useApi<MentorshipDetail>(`/mentorship/${id}`);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string[] | undefined>();
  const [sent, setSent] = useState<string | null>(null);
  const [day, setDay] = useState("");
  const [hour, setHour] = useState("");
  const [minute, setMinute] = useState("00");
  const [topic, setTopic] = useState("");
  const [booking, setBooking] = useState(false);
  const [bookErrors, setBookErrors] = useState<Record<string, string[]>>({});
  const [bookProblem, setBookProblem] = useState<string | null>(null);
  const [booked, setBooked] = useState<string | null>(null);

  if (loading) {
    return (
      <Screen>
        <Loading what="the conversation" />
      </Screen>
    );
  }
  if (error || !data) {
    return (
      <Screen>
        <Problem message={error ?? "We couldn't load this conversation."} onRetry={refresh} />
      </Screen>
    );
  }

  const active = data.status === "ACTIVE";
  const firstName = data.otherName.split(" ")[0];
  const upcoming = data.sessions.filter((s) => s.status === "SCHEDULED");

  const send = async () => {
    if (sending) return;
    setSending(true);
    setProblem(null);
    setFieldError(undefined);
    setSent(null);
    try {
      await api.post(`/mentorship/${id}/messages`, { body: draft });
      setDraft("");
      setSent(`Sent to ${firstName}.`);
      await refresh();
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors.body) setFieldError(err.fieldErrors.body);
      else setProblem(err instanceof Error ? err.message : "Your message couldn't be sent. Please try again.");
    } finally {
      setSending(false);
    }
  };

  const book = async () => {
    setBooking(true);
    setBookErrors({});
    setBookProblem(null);
    setBooked(null);
    try {
      const reply = await api.post<{ scheduledFor: string }>(`/mentorship/${id}/sessions`, {
        scheduledFor: `${day}T${hour}:${minute}`,
        topic,
      });
      setBooked(`Booked for ${when.format(new Date(reply.scheduledFor))}. ${firstName} has been told.`);
      setDay("");
      setHour("");
      setTopic("");
      await refresh();
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) setBookErrors(err.fieldErrors);
      else setBookProblem(err instanceof Error ? err.message : "The session couldn't be booked. Please try again.");
    } finally {
      setBooking(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen scroll>
        <View style={styles.profile}>
          <Avatar name={data.otherName} photoUrl={data.otherPhotoUrl} size={84} />
          <View style={styles.profileText}>
            <Heading>{data.otherName}</Heading>
            {data.otherDetail ? <Text style={styles.muted}>{data.otherDetail}</Text> : null}
          </View>
        </View>
        {data.goals ? <Body muted>Working on: {data.goals}</Body> : null}

        {active && (
          <Card>
            <View style={styles.callBox}>
              {data.otherIsInCall ? (
                <Text accessibilityRole="alert" style={styles.body}>
                  {data.otherName} is in a call now, waiting for you.
                </Text>
              ) : (
                <Text style={styles.muted}>
                  Voice or video, at any time, for as long as you like. {firstName} is told you&apos;re calling. Nothing is
                  recorded.
                </Text>
              )}
              <Button
                label={data.otherIsInCall ? "Join the call" : `Call ${firstName}`}
                accessibilityHint="Opens the call here in the app."
                onPress={() => openWebPage(data.callPath, "Call")}
              />
            </View>
          </Card>
        )}

        <SectionLabel>Conversation</SectionLabel>
        {data.messages.length === 0 ? (
          <Body muted>No messages yet. Say hello — {firstName} will get an email that you&apos;ve written.</Body>
        ) : (
          data.messages.map((message) => {
            const who = message.mine ? "You" : firstName;
            const at = when.format(new Date(message.createdAt));
            return (
              <Card key={message.id} style={message.mine ? styles.mine : styles.theirs} accessibilityLabel={`${who}, ${at}: ${message.body}`}>
                <View style={styles.whoRow}>
                  {!message.mine && <Avatar name={data.otherName} photoUrl={data.otherPhotoUrl} size={28} />}
                  <Text style={styles.who}>
                    {who} · {at}
                  </Text>
                </View>
                <Text style={styles.body}>{message.body}</Text>
              </Card>
            );
          })
        )}

        {active ? (
          <>
            <TextField
              label="Your message"
              value={draft}
              onChange={setDraft}
              multiline
              maxLength={5000}
              error={fieldError}
            />
            <FormAlert message={problem} />
            {sent && (
              <Text accessibilityLiveRegion="polite" style={styles.muted}>
                {sent}
              </Text>
            )}
            <Button label="Send" busy={sending} disabled={draft.trim().length === 0} onPress={() => void send()} />
          </>
        ) : (
          <Body muted>This mentorship has ended, so the conversation is closed.</Body>
        )}

        {upcoming.length > 0 && (
          <>
            <SectionLabel>Booked sessions</SectionLabel>
            {upcoming.map((session) => (
              <Card key={session.id}>
                <Text style={styles.body}>{when.format(new Date(session.scheduledFor))}</Text>
                {session.topic ? <Text style={styles.muted}>{session.topic}</Text> : null}
              </Card>
            ))}
          </>
        )}

        {active && (
          <>
            <SectionLabel>Book a session</SectionLabel>
            <Body muted>A time in both your diaries. You each get a reminder that morning; you can call at any time anyway.</Body>
            <DateField label="Day" value={day} onChange={setDay} fromYear={new Date().getFullYear()} toYear={new Date().getFullYear() + 1} required error={bookErrors.scheduledFor} />
            <SelectField label="Hour (Ghana time)" value={hour} options={HOURS} onChange={setHour} required />
            <SelectField label="Minutes" value={minute} options={MINUTES} onChange={setMinute} required />
            <TextField label="What it's about (optional)" value={topic} onChange={setTopic} maxLength={200} error={bookErrors.topic} />
            <FormAlert message={bookProblem} />
            {booked && (
              <Text accessibilityLiveRegion="polite" style={styles.muted}>
                {booked}
              </Text>
            )}
            <Button label="Book the session" busy={booking} disabled={!day || !hour} onPress={() => void book()} />
          </>
        )}

        {data.calls.length > 0 && (
          <>
            <SectionLabel>Recent calls</SectionLabel>
            {data.calls.map((call) => (
              <Text key={call.id} style={styles.muted}>
                {when.format(new Date(call.startedAt))} · {call.mine ? "You called" : `${firstName} called`} ·{" "}
                {call.withVideo ? "video" : "voice"} · {call.live ? "going on now" : call.length}
              </Text>
            ))}
            {data.calls.some((c) => c.live) && <Badge label="A call is going on" tone="warn" />}
          </>
        )}
      </Screen>
    </KeyboardAvoidingView>
  );
}
