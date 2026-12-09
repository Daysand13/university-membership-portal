import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { useApi } from "../src/data/useApi";
import { makeStyles } from "../src/a11y/preferences";
import { Body, Button, Card, Empty, Heading } from "../src/ui/components";
import { FormAlert, TextField } from "../src/ui/form";
import { Avatar, StatusPill } from "../src/ui/kit";
import { FormScreen, Loaded, saidDone, useSend } from "../src/ui/loaded";
import { Text } from "../src/ui/Text";
import { spacing } from "../src/theme";

/**
 * Graduates who mentor: who they are, what they do, when they're free and
 * whether they have room - and asking one, with a note about what the
 * student would like help with.
 */

type Mentor = {
  id: string;
  name: string;
  photoUrl: string | null;
  role: string | null;
  programme: string | null;
  graduationYear: number | null;
  bio: string | null;
  availability: string | null;
  activeMentees: number;
  capacity: number;
  hasRoom: boolean;
  myStatus: string | null;
  canAsk: boolean;
};

const useStyles = makeStyles((t) => ({
  person: { flexDirection: "row", gap: spacing.md, alignItems: "flex-start" },
  personText: { flex: 1, gap: 2 },
  name: { fontSize: t.type.subheading, fontWeight: "800", color: t.colours.heading },
  muted: { fontSize: t.type.small, color: t.colours.muted, lineHeight: t.type.small * 1.5 },
}));

export default function FindMentorScreen() {
  const styles = useStyles();
  const state = useApi<{ canAskAnother: boolean; mentors: Mentor[] }>("/mentors");
  const { busy, problem, errors, send } = useSend();
  const [asking, setAsking] = useState<string | null>(null);
  const [note, setNote] = useState("");

  const ask = async (mentor: Mentor) => {
    const reply = await send<{ message: string }>("/mentors", { alumniId: mentor.id, requestNote: note });
    if (!reply) return;
    setAsking(null);
    setNote("");
    saidDone(reply.message);
    router.back();
  };

  return (
    <Loaded state={state} what="mentors">
      {(data) => (
        <FormScreen>
          <Heading>Find a mentor</Heading>
          <Body muted>
            {data.canAskAnother
              ? "Graduates who've offered to mentor students. Read about them, and ask the one who fits."
              : "You have a mentor already. You can ask someone else once that mentorship ends."}
          </Body>

          {data.mentors.length === 0 ? (
            <Empty title="No mentors listed right now" description="Graduates offer to mentor from their own portal. Check back soon." />
          ) : (
            data.mentors.map((m) => {
              const detail = [m.role, m.programme, m.graduationYear ? `Class of ${m.graduationYear}` : null].filter(Boolean).join(" · ");
              return (
                <Card key={m.id}>
                  <View style={styles.person}>
                    <Avatar name={m.name} photoUrl={m.photoUrl} size={64} />
                    <View style={styles.personText}>
                      <Text accessibilityRole="header" style={styles.name}>
                        {m.name}
                      </Text>
                      {detail ? <Text style={styles.muted}>{detail}</Text> : null}
                      {m.myStatus === "REQUESTED" ? (
                        <StatusPill label="You've asked. Waiting for an answer" tone="warn" icon="time" />
                      ) : m.myStatus === "ACTIVE" ? (
                        <StatusPill label="Your mentor" tone="good" icon="checkmark-circle" />
                      ) : !m.hasRoom ? (
                        <StatusPill label="Full at the moment" tone="warn" icon="people" />
                      ) : null}
                    </View>
                  </View>
                  {m.bio ? <Body>{m.bio}</Body> : null}
                  {m.availability ? <Text style={styles.muted}>Usually free: {m.availability}</Text> : null}

                  {asking === m.id ? (
                    <View style={{ gap: spacing.sm }}>
                      <TextField
                        label={`What would you like ${m.name.split(" ")[0]}'s help with?`}
                        hint="A few sentences: your course, what you're working towards, and what would help."
                        value={note}
                        onChange={setNote}
                        multiline
                        required
                        maxLength={2000}
                        error={errors.requestNote}
                      />
                      <FormAlert message={problem} />
                      <Button label="Send the request" busy={busy} disabled={note.trim().length < 20} onPress={() => void ask(m)} />
                      <Button label="Cancel" variant="outline" onPress={() => setAsking(null)} />
                    </View>
                  ) : (
                    m.canAsk && <Button label={`Ask ${m.name.split(" ")[0]} to mentor you`} onPress={() => { setAsking(m.id); setNote(""); }} />
                  )}
                </Card>
              );
            })
          )}
        </FormScreen>
      )}
    </Loaded>
  );
}
