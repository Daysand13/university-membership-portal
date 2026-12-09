import { useState } from "react";
import { View } from "react-native";
import { useApi } from "../../src/data/useApi";
import { makeStyles, useTheme } from "../../src/a11y/preferences";
import { Body, Button, Card, Heading, Screen } from "../../src/ui/components";
import { ListGroup, ListRow, SectionHeader } from "../../src/ui/kit";
import { Bars } from "../../src/ui/bars";
import { Loaded } from "../../src/ui/loaded";
import { Text } from "../../src/ui/Text";
import { openFile } from "../../src/services/files";
import { spacing } from "../../src/theme";

/** How the association's money is raised and spent, as patrons see it, with the published reports. */

type Money = { pesewas: number; label: string };
type Finances = {
  view: "monthly" | "annual";
  totals: Record<"raised" | "dues" | "patronDonations" | "otherDonations" | "documents" | "expenses" | "balance", Money>;
  periods: { key: string; label: string; income: Money; expenses: Money }[];
  allocation: { name: string; amount: Money }[];
  funds: { name: string; amount: Money }[];
  reports: { id: string; title: string; description: string | null; createdAt: string }[];
};

const dateFormat = new Intl.DateTimeFormat("en-GH", { month: "long", year: "numeric" });

const useStyles = makeStyles((t) => ({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
  cell: { flexGrow: 1, minWidth: 140, gap: 2 },
  value: { fontSize: t.type.heading, fontWeight: "800", color: t.colours.heading },
  label: { fontSize: t.type.small, color: t.colours.muted },
  toggle: { flexDirection: "row", gap: spacing.sm },
  half: { flex: 1 },
}));

export default function FinancesScreen() {
  const styles = useStyles();
  const theme = useTheme();
  const [annual, setAnnual] = useState(false);
  const state = useApi<Finances>(`/patron/finances${annual ? "?view=annual" : ""}`);

  return (
    <Loaded state={state} what="the finances">
      {(data) => (
        <Screen scroll>
          <Heading>Finances</Heading>
          <Card>
            <View style={styles.grid}>
              {(
                [
                  ["Raised in all", data.totals.raised],
                  ["Spent", data.totals.expenses],
                  ["Balance", data.totals.balance],
                ] as const
              ).map(([label, money]) => (
                <View key={label} style={styles.cell} accessible accessibilityLabel={`${label}: ${money.label}`}>
                  <Text style={styles.value}>{money.label}</Text>
                  <Text style={styles.label}>{label}</Text>
                </View>
              ))}
            </View>
          </Card>

          <SectionHeader title="Where it came from" />
          <Card>
            <Bars
              colour={theme.colours.success}
              rows={[
                { label: "Members' dues", amount: data.totals.dues.pesewas, display: data.totals.dues.label },
                { label: "Patrons' gifts", amount: data.totals.patronDonations.pesewas, display: data.totals.patronDonations.label },
                { label: "Other gifts", amount: data.totals.otherDonations.pesewas, display: data.totals.otherDonations.label },
                { label: "CVs, letters, forms", amount: data.totals.documents.pesewas, display: data.totals.documents.label },
              ]}
            />
          </Card>

          <SectionHeader title={annual ? "Year by year" : "Month by month"} />
          <View style={styles.toggle}>
            <View style={styles.half}>
              <Button label="Monthly" variant={annual ? "outline" : "primary"} onPress={() => setAnnual(false)} />
            </View>
            <View style={styles.half}>
              <Button label="Yearly" variant={annual ? "primary" : "outline"} onPress={() => setAnnual(true)} />
            </View>
          </View>
          <Card>
            <ListGroup>
              {data.periods.map((p) => (
                <ListRow key={p.key} icon="calendar" tone="blue" title={p.label} subtitle={`In ${p.income.label} · Out ${p.expenses.label}`} />
              ))}
            </ListGroup>
          </Card>

          {data.allocation.length > 0 && (
            <>
              <SectionHeader title="Where it went" />
              <Card>
                <Bars colour={theme.colours.warning} rows={data.allocation.map((a) => ({ label: a.name, amount: a.amount.pesewas, display: a.amount.label }))} />
              </Card>
            </>
          )}
          {data.funds.length > 0 && (
            <>
              <SectionHeader title="Gifts by fund" />
              <Card>
                <Bars rows={data.funds.map((f) => ({ label: f.name, amount: f.amount.pesewas, display: f.amount.label }))} />
              </Card>
            </>
          )}

          <SectionHeader title="Financial reports" />
          {data.reports.length === 0 ? (
            <Body muted>No reports published yet.</Body>
          ) : (
            <ListGroup>
              {data.reports.map((r) => (
                <ListRow
                  key={r.id}
                  icon="document-text"
                  tone="green"
                  title={r.title}
                  subtitle={r.description ?? dateFormat.format(new Date(r.createdAt))}
                  onPress={() => void openFile("patron-document", r.id, r.title)}
                  accessibilityHint="Opens the report"
                />
              ))}
            </ListGroup>
          )}
        </Screen>
      )}
    </Loaded>
  );
}
