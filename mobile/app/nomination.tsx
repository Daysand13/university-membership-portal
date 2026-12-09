import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { useApi, useRefreshOnReturn } from "../src/data/useApi";
import { makeStyles } from "../src/a11y/preferences";
import { Body, Button, Card, Empty, Heading, Screen } from "../src/ui/components";
import { FormAlert, RadioGroup, TextField } from "../src/ui/form";
import { SectionHeader, StatusPill } from "../src/ui/kit";
import { FormScreen, Loaded, saidDone, useSend } from "../src/ui/loaded";
import { Text } from "../src/ui/Text";
import { startPayment } from "../src/services/pay";
import { AttachProblem, attachDocument, type Attached } from "../src/join/attach";
import { spacing } from "../src/theme";

/**
 * Standing for election: choosing a post, buying its nomination form
 * (through Paystack in the app), and sending the manifesto and a CV to the
 * Electoral Commission. Voting itself is at the ballot terminal only.
 */

type Nomination = {
  election: { id: string; title: string; noticeText: string | null; nominationStart: string | null; nominationEnd: string | null } | null;
  open?: boolean;
  duesPaid?: boolean;
  academicYear?: string;
  hasPortalCv?: boolean;
  positions?: { id: string; title: string; fee: string; free: boolean; paid: boolean }[];
  candidacy?: { position: string; status: string; reviewNote: string | null } | null;
};

const STATUS: Record<string, { label: string; tone: "good" | "warn" | "gold" }> = {
  PENDING: { label: "Waiting for the Electoral Commission", tone: "warn" },
  APPROVED: { label: "Approved. You're on the ballot", tone: "good" },
  REJECTED: { label: "Not approved", tone: "warn" },
};

const dateFormat = new Intl.DateTimeFormat("en-GH", { day: "numeric", month: "long", hour: "numeric", minute: "2-digit", timeZone: "Africa/Accra" });

const useStyles = makeStyles((t) => ({
  muted: { fontSize: t.type.small, color: t.colours.muted, lineHeight: t.type.small * 1.5 },
}));

export default function NominationScreen() {
  const state = useApi<Nomination>("/elections/nomination");
  useRefreshOnReturn(state.refresh);
  return <Loaded state={state} what="the nomination form">{(data) => <NominationForm data={data} refresh={state.refresh} />}</Loaded>;
}

function NominationForm({ data, refresh }: { data: Nomination; refresh: () => Promise<void> }) {
  const styles = useStyles();
  const { busy, problem, errors, send, setProblem } = useSend();
  const [positionId, setPositionId] = useState("");
  const [manifesto, setManifesto] = useState("");
  const [choice, setChoice] = useState(data.hasPortalCv ? "portal-cv" : "upload");
  const [file, setFile] = useState<Attached | null>(null);
  const [attaching, setAttaching] = useState(false);
  const [paying, setPaying] = useState(false);

  if (!data.election) {
    return (
      <Screen>
        <Empty title="No election open" description="When the Electoral Commission opens nominations, you can stand from here." />
      </Screen>
    );
  }
  if (data.candidacy) {
    const status = STATUS[data.candidacy.status] ?? { label: data.candidacy.status, tone: "gold" as const };
    return (
      <Screen scroll>
        <Heading>{data.election.title}</Heading>
        <Card>
          <Text style={styles.muted}>You are standing for</Text>
          <Heading level={2}>{data.candidacy.position}</Heading>
          <StatusPill label={status.label} tone={status.tone} />
          {data.candidacy.reviewNote ? <Body>{data.candidacy.reviewNote}</Body> : null}
        </Card>
      </Screen>
    );
  }

  const positions = data.positions ?? [];
  const chosen = positions.find((p) => p.id === positionId);
  const formReady = chosen ? chosen.free || chosen.paid : false;

  const buyForm = async () => {
    if (!chosen) return;
    setPaying(true);
    setProblem(null);
    try {
      await startPayment({ for: "nomination-form", positionId: chosen.id }, "Nomination form");
    } catch (err) {
      setProblem(err instanceof Error ? err.message : "The payment couldn't be started.");
    } finally {
      setPaying(false);
      void refresh();
    }
  };

  const attach = async () => {
    setAttaching(true);
    setProblem(null);
    try {
      const picked = await attachDocument("evidence");
      if (picked) setFile(picked);
    } catch (err) {
      setProblem(err instanceof AttachProblem ? err.message : "The file couldn't be attached.");
    } finally {
      setAttaching(false);
    }
  };

  const submit = async () => {
    const reply = await send<{ message: string }>("/elections/nomination", {
      positionId,
      manifesto,
      supportingChoice: choice,
      supportingToken: choice === "upload" ? (file?.token ?? "") : "",
    });
    if (!reply) return;
    saidDone(reply.message);
    router.back();
  };

  return (
    <FormScreen>
      <Heading>Stand for election</Heading>
      <Text style={styles.muted}>{data.election.title}</Text>
      {data.election.noticeText ? <Body>{data.election.noticeText}</Body> : null}
      {data.election.nominationEnd ? <Text style={styles.muted}>Nominations close {dateFormat.format(new Date(data.election.nominationEnd))}.</Text> : null}

      {!data.open ? (
        <Empty title="Nominations aren't open" description="You can stand once the Electoral Commission opens nominations." />
      ) : !data.duesPaid ? (
        <Card>
          <Text style={styles.muted}>To stand, your dues for {data.academicYear} need to be paid first.</Text>
          <Button label="Pay my dues" onPress={() => router.push("/dues")} />
        </Card>
      ) : (
        <>
          <RadioGroup
            label="The post you're standing for"
            value={positionId}
            onChange={setPositionId}
            required
            options={positions.map((p) => ({
              value: p.id,
              label: p.title,
              hint: p.free ? "No form fee" : p.paid ? `Form paid (${p.fee})` : `Form costs ${p.fee}`,
            }))}
            error={errors.positionId}
          />

          {chosen && !formReady && (
            <Card>
              <Text style={styles.muted}>Buy the nomination form for {chosen.title} first. It costs {chosen.fee}.</Text>
              <Button label={`Pay ${chosen.fee} for the form`} busy={paying} onPress={() => void buyForm()} />
            </Card>
          )}

          {formReady && (
            <>
              <SectionHeader title="Your manifesto" />
              <TextField
                label="What you would do in the post"
                hint="At least a few sentences. The Electoral Commission reads it, and voters see it on the ballot page."
                value={manifesto}
                onChange={setManifesto}
                multiline
                required
                error={errors.manifesto}
              />

              <SectionHeader title="Your CV" />
              <RadioGroup
                label="Which CV to send"
                value={choice}
                onChange={setChoice}
                options={[
                  ...(data.hasPortalCv ? [{ value: "portal-cv", label: "The CV from my CV builder" }] : []),
                  { value: "upload", label: "A file from my phone", hint: "A PDF, or a photo of each page." },
                ]}
                error={errors.supportingChoice}
              />
              {choice === "upload" && (
                <View style={{ gap: spacing.sm }}>
                  {file ? <Text style={styles.muted}>Attached: {file.name}</Text> : null}
                  <Button label={file ? "Choose a different file" : "Attach the file"} variant="outline" busy={attaching} onPress={() => void attach()} />
                  {errors.supportingUrl ? <Text style={styles.muted}>{errors.supportingUrl[0]}</Text> : null}
                </View>
              )}

              <FormAlert message={problem} />
              <Button label="Send my nomination" busy={busy} disabled={manifesto.trim().length < 40 || (choice === "upload" && !file)} onPress={() => void submit()} />
            </>
          )}
          {!formReady && <FormAlert message={problem} />}
        </>
      )}
    </FormScreen>
  );
}
