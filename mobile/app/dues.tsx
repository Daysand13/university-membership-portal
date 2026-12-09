import { useState } from "react";
import { View } from "react-native";
import { useApi, useRefreshOnReturn } from "../src/data/useApi";
import { useAuth } from "../src/auth/AuthContext";
import type { DuesSummary } from "../src/api/types";
import { makeStyles } from "../src/a11y/preferences";
import { Button, Card, Empty, Heading, Screen } from "../src/ui/components";
import { FormAlert } from "../src/ui/form";
import { ListGroup, ListRow, StatusPill } from "../src/ui/kit";
import { Loaded } from "../src/ui/loaded";
import { Text } from "../src/ui/Text";
import { startPayment } from "../src/services/pay";
import { openFile } from "../src/services/files";
import { spacing } from "../src/theme";

const dateFormat = new Intl.DateTimeFormat("en-GH", { day: "numeric", month: "long", year: "numeric" });

/**
 * What a student owes and has paid, and paying it. Paying opens Paystack's
 * checkout inside the app; the receipt for each payment opens in the
 * phone's PDF viewer.
 */

const useStyles = makeStyles((t) => ({
  amount: { fontSize: t.type.title, fontWeight: "800", color: t.colours.heading },
  muted: { fontSize: t.type.small, color: t.colours.muted, lineHeight: t.type.small * 1.5 },
}));

export default function DuesScreen() {
  const styles = useStyles();
  const { identity } = useAuth();
  const isMember = identity?.audience === "MEMBER";
  const state = useApi<DuesSummary>("/dues", { enabled: isMember });
  useRefreshOnReturn(state.refresh);
  const [paying, setPaying] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  if (!isMember) {
    return (
      <Screen>
        <Empty title="Dues are for students" description="Graduates and patrons don't pay dues." />
      </Screen>
    );
  }

  const pay = async () => {
    setPaying(true);
    setProblem(null);
    try {
      await startPayment({ for: "dues" }, "Pay dues");
    } catch (err) {
      setProblem(err instanceof Error ? err.message : "The payment couldn't be started. Please try again.");
    } finally {
      setPaying(false);
    }
  };

  return (
    <Loaded state={state} what="your dues">
      {(data) => (
        <Screen scroll>
          <Heading>Dues for {data.academicYear}</Heading>

          <Card>
            <StatusPill label={data.paid ? "Paid" : "Not paid yet"} tone={data.paid ? "good" : "warn"} icon={data.paid ? "checkmark-circle" : "time"} />
            <Text style={styles.amount}>{data.fee.amountLabel}</Text>
            <Text style={styles.muted}>{data.fee.tierLabel}</Text>
            {!data.paid && (
              <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
                <FormAlert message={problem} />
                <Button label={`Pay ${data.fee.amountLabel}`} busy={paying} onPress={() => void pay()} />
                <Text style={styles.muted}>By card or Mobile Money, through Paystack. You can also pay at the office.</Text>
              </View>
            )}
          </Card>

          <Heading level={2}>Your payments</Heading>
          {data.payments.length === 0 ? (
            <Card>
              <Text style={styles.muted}>Nothing recorded yet.</Text>
            </Card>
          ) : (
            <ListGroup>
              {data.payments.map((payment) => {
                const received = payment.status === "SUCCESS";
                const when = payment.paidAt ? dateFormat.format(new Date(payment.paidAt)) : "not completed";
                return (
                  <ListRow
                    key={payment.id}
                    icon={received ? "receipt" : "alert-circle"}
                    tone={received ? "green" : "orange"}
                    title={`${payment.amountLabel} · ${payment.academicYear}`}
                    subtitle={received ? `Received ${when}. Tap for the receipt.` : payment.status === "PENDING" ? "Unfinished" : "Didn't go through"}
                    onPress={received ? () => void openFile("dues-receipt", payment.id, `ASSN-receipt-${payment.academicYear}`) : undefined}
                    accessibilityHint={received ? "Opens the receipt" : undefined}
                  />
                );
              })}
            </ListGroup>
          )}
        </Screen>
      )}
    </Loaded>
  );
}
