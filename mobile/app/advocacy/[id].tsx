import { useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { useApi } from "../../src/data/useApi";
import { makeStyles } from "../../src/a11y/preferences";
import { Body, Button, Card, Heading } from "../../src/ui/components";
import { FormAlert, RadioGroup, TextField } from "../../src/ui/form";
import { SectionHeader, StatusPill } from "../../src/ui/kit";
import { FormScreen, Loaded, saidDone, useSend } from "../../src/ui/loaded";
import { Text } from "../../src/ui/Text";

/** One accessibility issue, for a patron: where it stands, what other patrons have done, and acting on it. */

type Issue = {
  issue: {
    id: string;
    title: string;
    summary: string;
    category: string;
    location: string | null;
    statusLabel: string;
    reportedOn: string;
    resolvedAt: string | null;
    resolutionNote: string | null;
    canAct: boolean;
    actionTypes: { value: string; label: string }[];
    actions: { id: string; by: string; byYou: boolean; type: string; message: string | null; createdAt: string }[];
  };
};

const dateFormat = new Intl.DateTimeFormat("en-GH", { day: "numeric", month: "long", year: "numeric" });

const useStyles = makeStyles((t) => ({
  muted: { fontSize: t.type.small, color: t.colours.muted, lineHeight: t.type.small * 1.5 },
  strong: { fontSize: t.type.body, fontWeight: "700", color: t.colours.ink },
}));

export default function IssueScreen() {
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const state = useApi<Issue>(`/advocacy?issue=${encodeURIComponent(id)}`);
  const { busy, problem, errors, send } = useSend();
  const [type, setType] = useState("");
  const [message, setMessage] = useState("");

  return (
    <Loaded state={state} what="the issue">
      {({ issue }) => {
        const act = async () => {
          const reply = await send<{ message: string }>("/advocacy", { action: "issue-action", issueId: issue.id, type, message });
          if (!reply) return;
          setType("");
          setMessage("");
          saidDone(reply.message);
          await state.refresh();
        };
        return (
          <FormScreen>
            <Heading>{issue.title}</Heading>
            <StatusPill label={issue.statusLabel} tone={issue.resolvedAt ? "good" : "warn"} />
            <Text style={styles.muted}>
              {[issue.category, issue.location, `Raised ${dateFormat.format(new Date(issue.reportedOn))}`].filter(Boolean).join(" · ")}
            </Text>
            <Body>{issue.summary}</Body>
            {issue.resolutionNote ? (
              <Card>
                <Text style={styles.strong}>How it was resolved</Text>
                <Body>{issue.resolutionNote}</Body>
              </Card>
            ) : null}

            <SectionHeader title="What patrons have done" />
            {issue.actions.length === 0 ? (
              <Body muted>Nobody has acted on this yet.</Body>
            ) : (
              issue.actions.map((a) => (
                <Card key={a.id}>
                  <Text style={styles.strong}>
                    {a.byYou ? "You" : a.by} · {a.type}
                  </Text>
                  <Text style={styles.muted}>{dateFormat.format(new Date(a.createdAt))}</Text>
                  {a.message ? <Body>{a.message}</Body> : null}
                </Card>
              ))
            )}

            {issue.canAct && (
              <>
                <SectionHeader title="Act on it" />
                <RadioGroup label="What you've done" value={type} onChange={setType} options={issue.actionTypes} required error={errors.type} />
                <TextField label="A note for the executive (optional)" value={message} onChange={setMessage} multiline error={errors.message} />
                <FormAlert message={problem} />
                <Button label="Tell the executive" busy={busy} disabled={!type} onPress={() => void act()} />
              </>
            )}
          </FormScreen>
        );
      }}
    </Loaded>
  );
}
