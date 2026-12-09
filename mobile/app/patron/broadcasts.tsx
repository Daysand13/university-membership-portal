import { useState } from "react";
import { useApi } from "../../src/data/useApi";
import { makeStyles } from "../../src/a11y/preferences";
import { Body, Button, Card, Heading } from "../../src/ui/components";
import { CheckField, FormAlert, RadioGroup, TextField } from "../../src/ui/form";
import { SectionHeader, StatusPill } from "../../src/ui/kit";
import { confirmFirst, FormScreen, Loaded, saidDone, useSend } from "../../src/ui/loaded";
import { Text } from "../../src/ui/Text";

/** A patron writing to the members. The executive reviews each message before it goes out. */

type Broadcasts = {
  audiences: { value: string; label: string; description: string }[];
  broadcasts: { id: string; subject: string; audience: string; status: string; statusLabel: string; reviewNote: string | null; canWithdraw: boolean; createdAt: string }[];
};

const dateFormat = new Intl.DateTimeFormat("en-GH", { day: "numeric", month: "short", year: "numeric" });

const useStyles = makeStyles((t) => ({
  title: { fontSize: t.type.subheading, fontWeight: "800", color: t.colours.heading },
  muted: { fontSize: t.type.small, color: t.colours.muted, lineHeight: t.type.small * 1.5 },
}));

export default function BroadcastsScreen() {
  const styles = useStyles();
  const state = useApi<Broadcasts>("/patron/broadcasts");
  const { busy, problem, errors, send } = useSend();
  const [audience, setAudience] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState(true);
  const [portal, setPortal] = useState(true);

  const submit = async () => {
    const reply = await send<{ message: string }>("/patron/broadcasts", { action: "send", audience, subject, message, sendEmail: email, postToPortal: portal });
    if (!reply) return;
    setSubject("");
    setMessage("");
    saidDone(reply.message);
    await state.refresh();
  };

  return (
    <Loaded state={state} what="your broadcasts">
      {(data) => (
        <FormScreen>
          <Heading>Write to the members</Heading>
          <Body muted>The executive reads it first, then sends it on your behalf.</Body>
          <RadioGroup
            label="Who it's for"
            value={audience}
            onChange={setAudience}
            required
            options={data.audiences.map((a) => ({ value: a.value, label: a.label, hint: a.description }))}
            error={errors.audience}
          />
          <TextField label="Subject" value={subject} onChange={setSubject} required error={errors.subject} />
          <TextField label="Your message" value={message} onChange={setMessage} multiline required hint="Leave an empty line between paragraphs." error={errors.message} />
          <CheckField label="Send it by email" checked={email} onChange={setEmail} error={errors.sendEmail} />
          <CheckField label="Post it in the members' announcements" checked={portal} onChange={setPortal} />
          <FormAlert message={problem} />
          <Button label="Send to the executive" busy={busy} disabled={!audience || !subject.trim() || !message.trim()} onPress={() => void submit()} />

          {data.broadcasts.length > 0 && <SectionHeader title="Sent before" />}
          {data.broadcasts.map((b) => (
            <Card key={b.id}>
              <Text style={styles.title}>{b.subject}</Text>
              <Text style={styles.muted}>
                {b.audience} · {dateFormat.format(new Date(b.createdAt))}
              </Text>
              <StatusPill label={b.statusLabel} tone={b.status === "APPROVED" ? "good" : "warn"} />
              {b.reviewNote ? <Body muted>The executive: {b.reviewNote}</Body> : null}
              {b.canWithdraw && (
                <Button
                  label="Withdraw it"
                  variant="outline"
                  onPress={() =>
                    confirmFirst("Withdraw this message?", "It won't be sent.", "Withdraw", async () => {
                      if (await send("/patron/broadcasts", { action: "withdraw", id: b.id })) await state.refresh();
                    })
                  }
                />
              )}
            </Card>
          ))}
        </FormScreen>
      )}
    </Loaded>
  );
}
