import { useState } from "react";
import { View } from "react-native";
import { useApi } from "../src/data/useApi";
import { makeStyles } from "../src/a11y/preferences";
import { Body, Button, Card, Empty, Heading } from "../src/ui/components";
import { FormAlert, TextField } from "../src/ui/form";
import { SectionHeader, StatusPill } from "../src/ui/kit";
import { confirmFirst, FormScreen, Loaded, useSend } from "../src/ui/loaded";
import { Text } from "../src/ui/Text";
import { spacing } from "../src/theme";

/** Study groups students run for themselves: joining one, or starting one. */

type Group = {
  id: string;
  name: string;
  focus: string;
  description: string | null;
  meetingInfo: string | null;
  startedBy: string;
  memberCount: number;
  hasJoined: boolean;
  isMine: boolean;
};

const useStyles = makeStyles((t) => ({
  title: { fontSize: t.type.subheading, fontWeight: "800", color: t.colours.heading },
  muted: { fontSize: t.type.small, color: t.colours.muted, lineHeight: t.type.small * 1.5 },
  actions: { flexDirection: "row", gap: spacing.sm, flexWrap: "wrap", marginTop: spacing.sm },
}));

const BLANK = { name: "", focus: "", description: "", meetingInfo: "" };

export default function StudyGroupsScreen() {
  const styles = useStyles();
  const state = useApi<{ groups: Group[] }>("/study-groups");
  const { busy, problem, errors, send } = useSend();
  const [starting, setStarting] = useState(false);
  const [form, setForm] = useState(BLANK);
  const [working, setWorking] = useState<string | null>(null);

  const act = async (action: "join" | "leave" | "close", groupId: string) => {
    setWorking(groupId);
    const reply = await send("/study-groups", { action, groupId });
    setWorking(null);
    if (reply) await state.refresh();
  };

  const create = async () => {
    const reply = await send("/study-groups", { action: "create", ...form });
    if (!reply) return;
    setForm(BLANK);
    setStarting(false);
    await state.refresh();
  };

  return (
    <Loaded state={state} what="study groups">
      {(data) => (
        <FormScreen>
          <Heading>Study groups</Heading>
          <Body muted>Groups students run for themselves. Join one, or start one for your course.</Body>
          <FormAlert message={starting ? null : problem} />

          {starting ? (
            <Card>
              <SectionHeader title="Start a group" />
              <TextField label="Name" value={form.name} onChange={(v) => setForm({ ...form, name: v })} required error={errors.name} />
              <TextField label="Course or subject" value={form.focus} onChange={(v) => setForm({ ...form, focus: v })} required error={errors.focus} />
              <TextField label="What the group is for" value={form.description} onChange={(v) => setForm({ ...form, description: v })} multiline error={errors.description} />
              <TextField
                label="When and where you meet"
                hint="For example: Thursdays at 4pm, library room 2, or on WhatsApp."
                value={form.meetingInfo}
                onChange={(v) => setForm({ ...form, meetingInfo: v })}
                error={errors.meetingInfo}
              />
              <FormAlert message={problem} />
              <Button label="Start the group" busy={busy} onPress={() => void create()} />
              <Button label="Cancel" variant="outline" onPress={() => setStarting(false)} />
            </Card>
          ) : (
            <Button label="Start a group" variant="outline" onPress={() => setStarting(true)} />
          )}

          {data.groups.length === 0 ? (
            <Empty title="No groups yet" description="Start the first one for your course." />
          ) : (
            data.groups.map((g) => (
              <Card key={g.id}>
                <Text accessibilityRole="header" style={styles.title}>
                  {g.name}
                </Text>
                <Text style={styles.muted}>
                  {g.focus} · {g.memberCount} {g.memberCount === 1 ? "member" : "members"} · started by {g.isMine ? "you" : g.startedBy}
                </Text>
                {g.hasJoined && <StatusPill label={g.isMine ? "Your group" : "You're in this group"} tone="good" icon="checkmark-circle" />}
                {g.description ? <Body>{g.description}</Body> : null}
                {g.meetingInfo ? <Text style={styles.muted}>Meets: {g.meetingInfo}</Text> : null}
                <View style={styles.actions}>
                  {!g.hasJoined && <Button label="Join" busy={working === g.id} onPress={() => void act("join", g.id)} />}
                  {g.hasJoined && !g.isMine && <Button label="Leave" variant="outline" busy={working === g.id} onPress={() => void act("leave", g.id)} />}
                  {g.isMine && (
                    <Button
                      label="Close the group"
                      variant="danger"
                      busy={working === g.id}
                      onPress={() => confirmFirst("Close this group?", "Nobody will be able to join it any more.", "Close it", () => void act("close", g.id))}
                    />
                  )}
                </View>
              </Card>
            ))
          )}
        </FormScreen>
      )}
    </Loaded>
  );
}
