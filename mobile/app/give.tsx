import { useState } from "react";
import { View } from "react-native";
import { useApi, useRefreshOnReturn } from "../src/data/useApi";
import { useAuth } from "../src/auth/AuthContext";
import { makeStyles } from "../src/a11y/preferences";
import { Body, Button, Card, Heading } from "../src/ui/components";
import { CheckField, FormAlert, RadioGroup, TextField } from "../src/ui/form";
import { ListGroup, ListRow, SectionHeader } from "../src/ui/kit";
import { FormScreen, Loaded } from "../src/ui/loaded";
import { Text } from "../src/ui/Text";
import { readable } from "../src/ui/html";
import { startPayment } from "../src/services/pay";
import { spacing } from "../src/theme";

/**
 * Giving to the association - one screen for everybody. A gift is paid
 * through Paystack inside the app; the association's bank and Mobile Money
 * details are here for anyone who'd rather give another way.
 */

type Giving = {
  onlineEnabled: boolean;
  minCedis: number;
  maxCedis: number;
  canGiveAnonymously: boolean;
  funds: { value: string; label: string; description: string }[];
  intro: string | null;
  instructions: string | null;
  bankDetails: string | null;
  mobileMoneyDetails: string | null;
  contactInfo: string | null;
  impact: { studentsSupported: number; assistiveDevicesFunded: number; welfarePaid: string };
  lifetime: string | null;
  gifts: { id: string; amount: string; fund: string; received: boolean; date: string }[];
};

const AMOUNTS = ["20", "50", "100", "200", "500"];
const dateFormat = new Intl.DateTimeFormat("en-GH", { day: "numeric", month: "short", year: "numeric" });

const useStyles = makeStyles((t) => ({
  stats: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
  stat: { flexGrow: 1, minWidth: 120, gap: 2 },
  value: { fontSize: t.type.title, fontWeight: "800", color: t.colours.heading },
  label: { fontSize: t.type.small, color: t.colours.muted },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  body: { fontSize: t.type.body, color: t.colours.ink, lineHeight: t.type.body * 1.5 },
}));

export default function GiveScreen() {
  const state = useApi<Giving>("/giving");
  useRefreshOnReturn(state.refresh);
  return <Loaded state={state} what="giving">{(data) => <GiveForm data={data} />}</Loaded>;
}

function GiveForm({ data }: { data: Giving }) {
  const styles = useStyles();
  const { identity } = useAuth();
  const [amount, setAmount] = useState("100");
  const [fund, setFund] = useState(data.funds[0]?.value ?? "");
  const [anonymous, setAnonymous] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string[]>>({});

  const give = async () => {
    setBusy(true);
    setProblem(null);
    setErrors({});
    try {
      await startPayment({ for: "gift", amount, fund, anonymous }, "Give");
    } catch (err) {
      const fieldErrors = (err as { fieldErrors?: Record<string, string[]> }).fieldErrors;
      if (fieldErrors && Object.keys(fieldErrors).length) setErrors(fieldErrors);
      setProblem(err instanceof Error ? err.message : "The gift couldn't be started. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <FormScreen>
      <Heading>Give</Heading>
      {data.intro ? <Body>{readable(data.intro)}</Body> : <Body muted>Every gift goes to students with special needs at UEW.</Body>}

      <Card>
        <View style={styles.stats}>
          {[
            [String(data.impact.studentsSupported), "Students supported"],
            [String(data.impact.assistiveDevicesFunded), "Assistive devices funded"],
            [data.impact.welfarePaid, "Paid out in welfare"],
          ].map(([value, label]) => (
            <View key={label} style={styles.stat} accessible accessibilityLabel={`${label}: ${value}`}>
              <Text style={styles.value}>{value}</Text>
              <Text style={styles.label}>{label}</Text>
            </View>
          ))}
        </View>
      </Card>

      {data.onlineEnabled && (
        <>
          <SectionHeader title="Give now" />
          <View style={styles.chips}>
            {AMOUNTS.map((a) => (
              <Button key={a} label={`GH₵ ${a}`} variant={amount === a ? "primary" : "outline"} onPress={() => setAmount(a)} />
            ))}
          </View>
          <TextField
            label="Amount in cedis"
            hint={`Between GH₵ ${data.minCedis} and GH₵ ${data.maxCedis.toLocaleString()}.`}
            value={amount}
            onChange={setAmount}
            keyboardType="decimal-pad"
            required
            error={errors.amount}
          />
          <RadioGroup
            label="What it's for"
            value={fund}
            onChange={setFund}
            options={data.funds.map((f) => ({ value: f.value, label: f.label, hint: f.description }))}
            error={errors.fund}
          />
          {data.canGiveAnonymously && (
            <CheckField label="Give anonymously" hint="Your name won't appear on the honour roll." checked={anonymous} onChange={setAnonymous} />
          )}
          <FormAlert message={problem} />
          <Button label={`Give GH₵ ${amount || "…"}`} busy={busy} disabled={!amount || !fund} onPress={() => void give()} accessibilityHint="Opens Paystack's secure checkout" />
        </>
      )}

      {(data.bankDetails || data.mobileMoneyDetails || data.instructions) && (
        <>
          <SectionHeader title="Other ways to give" />
          {data.instructions ? <Card><Text style={styles.body}>{readable(data.instructions)}</Text></Card> : null}
          {data.mobileMoneyDetails ? (
            <Card>
              <Text style={styles.label}>Mobile Money</Text>
              <Text selectable style={styles.body}>{readable(data.mobileMoneyDetails)}</Text>
            </Card>
          ) : null}
          {data.bankDetails ? (
            <Card>
              <Text style={styles.label}>Bank transfer</Text>
              <Text selectable style={styles.body}>{readable(data.bankDetails)}</Text>
            </Card>
          ) : null}
          {data.contactInfo ? <Body muted>{readable(data.contactInfo)}</Body> : null}
        </>
      )}

      {identity?.audience !== "MEMBER" && data.gifts.length > 0 && (
        <>
          <SectionHeader title={data.lifetime ? `Your gifts · ${data.lifetime} in all` : "Your gifts"} />
          <ListGroup>
            {data.gifts.map((g) => (
              <ListRow
                key={g.id}
                icon={g.received ? "heart" : "time"}
                tone={g.received ? "rose" : "orange"}
                title={`${g.amount} · ${g.fund}`}
                subtitle={`${dateFormat.format(new Date(g.date))}${g.received ? "" : " · not completed"}`}
              />
            ))}
          </ListGroup>
        </>
      )}
    </FormScreen>
  );
}
