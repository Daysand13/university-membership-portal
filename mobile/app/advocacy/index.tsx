import { useState } from "react";
import { router } from "expo-router";
import { useApi, useRefreshOnReturn } from "../../src/data/useApi";
import { makeStyles } from "../../src/a11y/preferences";
import { Body, Button, Card, Empty, Heading } from "../../src/ui/components";
import { FormAlert, TextField } from "../../src/ui/form";
import { ListGroup, ListRow, SectionHeader, StatusPill } from "../../src/ui/kit";
import { confirmFirst, FormScreen, Loaded, saidDone, useSend } from "../../src/ui/loaded";
import { Text } from "../../src/ui/Text";
import { readable } from "../../src/ui/html";

/**
 * The association's advocacy: campaigns graduates co-sign and patrons
 * endorse, and - for patrons - the accessibility issues raised with the
 * university, where they can act.
 */

type Advocacy = {
  side: "patron" | "alumni";
  campaigns: {
    id: string;
    title: string;
    summary: string;
    details: string | null;
    initiatedBy: string | null;
    targetBody: string | null;
    statusLabel: string;
    open: boolean;
    endorsementCount: number;
    endorsedByMe: boolean;
  }[];
  issues: { id: string; title: string; category: string; location: string | null; statusLabel: string; resolved: boolean; actionCount: number }[];
};

const useStyles = makeStyles((t) => ({
  title: { fontSize: t.type.subheading, fontWeight: "800", color: t.colours.heading },
  muted: { fontSize: t.type.small, color: t.colours.muted, lineHeight: t.type.small * 1.5 },
}));

export default function AdvocacyScreen() {
  const styles = useStyles();
  const state = useApi<Advocacy>("/advocacy");
  useRefreshOnReturn(state.refresh);
  const { busy, problem, errors, send } = useSend();
  const [signing, setSigning] = useState<string | null>(null);
  const [comment, setComment] = useState("");

  return (
    <Loaded state={state} what="advocacy">
      {(data) => {
        const verb = data.side === "patron" ? "Endorse" : "Co-sign";
        const endorse = async (campaignId: string) => {
          const reply = await send<{ message: string }>("/advocacy", { action: "endorse", campaignId, comment });
          if (!reply) return;
          setSigning(null);
          setComment("");
          saidDone(reply.message);
          await state.refresh();
        };
        const withdraw = (campaignId: string) =>
          confirmFirst("Take your name off?", "You can add it again while the campaign is running.", "Take it off", async () => {
            if (await send("/advocacy", { action: "withdraw", campaignId })) await state.refresh();
          });

        return (
          <FormScreen>
            <Heading>Advocacy</Heading>
            <Body muted>
              {data.side === "patron"
                ? "Campaigns the association is running, and accessibility issues raised with the university. Your name carries weight."
                : "Campaigns for access at UEW. Co-signing adds your name as a graduate who backs it."}
            </Body>

            <SectionHeader title="Campaigns" />
            {data.campaigns.length === 0 && <Empty title="No campaigns right now" />}
            {data.campaigns.map((c) => (
              <Card key={c.id}>
                <Text accessibilityRole="header" style={styles.title}>
                  {c.title}
                </Text>
                <StatusPill label={`${c.statusLabel} · ${c.endorsementCount} backing it`} tone={c.open ? "good" : "gold"} />
                <Body>{c.summary}</Body>
                {c.details ? <Text style={styles.muted}>{readable(c.details)}</Text> : null}
                {c.targetBody ? <Text style={styles.muted}>Asking: {c.targetBody}</Text> : null}
                {c.endorsedByMe ? (
                  <>
                    <StatusPill label={data.side === "patron" ? "You've endorsed this" : "You've co-signed this"} tone="good" icon="checkmark-circle" />
                    {c.open && <Button label="Take my name off" variant="outline" onPress={() => withdraw(c.id)} />}
                  </>
                ) : c.open ? (
                  signing === c.id ? (
                    <>
                      <TextField label="A word of support (optional)" value={comment} onChange={setComment} multiline error={errors.comment} />
                      <FormAlert message={problem} />
                      <Button label={`${verb} this campaign`} busy={busy} onPress={() => void endorse(c.id)} />
                      <Button label="Cancel" variant="outline" onPress={() => setSigning(null)} />
                    </>
                  ) : (
                    <Button label={verb} onPress={() => { setSigning(c.id); setComment(""); }} />
                  )
                ) : null}
              </Card>
            ))}

            {data.side === "patron" && (
              <>
                <SectionHeader title="Accessibility issues" />
                {data.issues.length === 0 ? (
                  <Empty title="No issues raised" />
                ) : (
                  <ListGroup>
                    {data.issues.map((i) => (
                      <ListRow
                        key={i.id}
                        icon={i.resolved ? "checkmark-circle" : "alert-circle"}
                        tone={i.resolved ? "green" : "orange"}
                        title={i.title}
                        subtitle={[i.category, i.location, i.statusLabel, i.actionCount ? `${i.actionCount} patron actions` : null].filter(Boolean).join(" · ")}
                        onPress={() => router.push(`/advocacy/${i.id}`)}
                      />
                    ))}
                  </ListGroup>
                )}
              </>
            )}
            {!signing && <FormAlert message={problem} />}
          </FormScreen>
        );
      }}
    </Loaded>
  );
}
