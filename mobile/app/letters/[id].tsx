import { useEffect, useState } from "react";
import { View } from "react-native";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useApi, useRefreshOnReturn } from "../../src/data/useApi";
import { makeStyles } from "../../src/a11y/preferences";
import { Button, Card, Heading } from "../../src/ui/components";
import { DateField, FormAlert, SelectField, TextField } from "../../src/ui/form";
import { SectionHeader, StatusPill } from "../../src/ui/kit";
import { SignatureField } from "../../src/ui/editors";
import { confirmFirst, FormScreen, Loaded, useSend } from "../../src/ui/loaded";
import { Text } from "../../src/ui/Text";
import { openFile } from "../../src/services/files";
import { startPayment } from "../../src/services/pay";
import { spacing } from "../../src/theme";

/**
 * Writing one letter: who it's from and to, what it says, and how it's
 * signed. Saved as the person goes; downloaded as a PDF once paid for.
 */

type Letter = Record<string, string>;
type LetterList = { price: string; salutations: string[]; closings: string[]; blank: Letter };
type LetterOne = { id: string; letter: Letter; paid: boolean; price: string };

const useStyles = makeStyles((t) => ({
  muted: { fontSize: t.type.small, color: t.colours.muted, lineHeight: t.type.small * 1.5 },
}));

export default function LetterScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === "new";
  const lists = useApi<LetterList>("/letters");
  const one = useApi<LetterOne>(`/letters/${id}`, { enabled: !isNew });
  useRefreshOnReturn(one.refresh);

  if (isNew) {
    return <Loaded state={lists} what="a new letter">{(l) => <LetterEditor id={null} letter={l.blank} lists={l} paid={false} />}</Loaded>;
  }
  return (
    <Loaded state={lists} what="the letter">
      {(l) => <Loaded state={one} what="the letter">{(o) => <LetterEditor id={o.id} letter={o.letter} lists={l} paid={o.paid} />}</Loaded>}
    </Loaded>
  );
}

function LetterEditor({ id, letter: initial, lists, paid }: { id: string | null; letter: Letter; lists: LetterList; paid: boolean }) {
  const styles = useStyles();
  const { busy, problem, errors, send, setProblem } = useSend();
  const [letter, setLetter] = useState<Letter>(initial);
  const [letterId, setLetterId] = useState<string | null>(id);
  const [changed, setChanged] = useState(id === null);
  const [saved, setSaved] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const year = new Date().getFullYear();

  useEffect(() => setLetter(initial), [initial]);

  const set = (key: string) => (value: string) => {
    setLetter((l) => ({ ...l, [key]: value }));
    setChanged(true);
    setSaved(null);
  };
  const field = (key: string, label: string, extra: Partial<React.ComponentProps<typeof TextField>> = {}) => (
    <TextField label={label} value={letter[key] ?? ""} onChange={set(key)} error={errors[key]} {...extra} />
  );

  const save = async (): Promise<string | null> => {
    if (letterId === null) {
      const reply = await send<{ id: string }>("/letters", letter);
      if (!reply) return null;
      setLetterId(reply.id);
      setChanged(false);
      setSaved("Saved.");
      router.setParams({ id: reply.id });
      return reply.id;
    }
    const reply = await send<{ message: string }>(`/letters/${letterId}`, { letter });
    if (!reply) return null;
    setChanged(false);
    setSaved(reply.message);
    return letterId;
  };

  const download = async () => {
    const savedId = changed || !letterId ? await save() : letterId;
    if (!savedId) return;
    setOpening(true);
    try {
      if (paid) await openFile("letter", savedId, letter.title || "letter");
      else await startPayment({ for: "letter", letterId: savedId }, "Pay for your letter");
    } catch (err) {
      setProblem(err instanceof Error ? err.message : "That didn't work. Please try again.");
    } finally {
      setOpening(false);
    }
  };

  const remove = () =>
    confirmFirst("Delete this letter?", "It can't be brought back.", "Delete", async () => {
      if (letterId && (await send(`/letters/${letterId}`, { action: "delete" }))) router.back();
    });

  return (
    <FormScreen>
      <Stack.Screen options={{ title: letterId ? "Letter" : "New letter" }} />
      <Heading>{letter.title || "New letter"}</Heading>
      <Card>
        {paid ? (
          <StatusPill label="Paid. Download it as often as you like" tone="good" icon="checkmark-circle" />
        ) : (
          <Text style={styles.muted}>Writing and saving are free. Downloading this letter costs {lists.price}.</Text>
        )}
        <Button
          label={paid ? "Save and open the letter" : `Save, and pay ${lists.price} to download`}
          busy={opening}
          disabled={busy}
          onPress={() => void download()}
        />
      </Card>

      {field("title", "A name for this letter", { required: true, hint: "Only you see this, to find it again." })}

      <SectionHeader title="From" />
      {field("senderName", "Your name", { required: true })}
      {field("senderAddress", "Your address", { multiline: true })}
      {field("senderPhone", "Your phone", { keyboardType: "phone-pad" })}
      {field("senderEmail", "Your email", { keyboardType: "email-address", autoCapitalize: "none" })}
      <DateField label="Date on the letter (empty means the day you download it)" value={letter.letterDate ?? ""} onChange={set("letterDate")} fromYear={year - 1} toYear={year + 1} error={errors.letterDate} />

      <SectionHeader title="To" />
      {field("recipientName", "Their name")}
      {field("recipientTitle", "Their title or position")}
      {field("recipientOrganisation", "Organisation")}
      {field("recipientAddress", "Address", { multiline: true })}

      <SectionHeader title="The letter" />
      <SelectField label="Opening" value={letter.salutation ?? ""} options={lists.salutations} onChange={set("salutation")} required error={errors.salutation} />
      {field("subject", "Subject (optional)", { hint: "Printed in bold above the letter." })}
      {field("body", "The letter", { multiline: true, required: true, hint: "Leave an empty line between paragraphs." })}
      <SelectField label="Signing off" value={letter.closing ?? ""} options={lists.closings} onChange={set("closing")} required error={errors.closing} />
      <SignatureField
        kind={letter.signatureKind ?? "NONE"}
        data={letter.signatureData ?? ""}
        onChange={(kind, data) => {
          setLetter((l) => ({ ...l, signatureKind: kind, signatureData: data }));
          setChanged(true);
        }}
        error={errors.signatureData}
      />

      <View style={{ gap: spacing.sm }}>
        <FormAlert message={problem} />
        {saved && (
          <Text accessibilityLiveRegion="polite" style={styles.muted}>
            {saved}
          </Text>
        )}
        <Button label="Save the letter" busy={busy} onPress={() => void save()} />
        {letterId && <Button label="Delete this letter" variant="danger" onPress={remove} />}
      </View>
    </FormScreen>
  );
}
