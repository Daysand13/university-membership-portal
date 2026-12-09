import { View } from "react-native";
import { useApi } from "../../src/data/useApi";
import { makeStyles, useTheme } from "../../src/a11y/preferences";
import { Card, Heading, Screen } from "../../src/ui/components";
import { SectionHeader } from "../../src/ui/kit";
import { Bars } from "../../src/ui/bars";
import { Loaded } from "../../src/ui/loaded";
import { Text } from "../../src/ui/Text";
import { spacing } from "../../src/theme";

/** The association's membership in numbers, for patrons. */

type Insights = {
  overview: { totalMembers: number; students: number; activeStudents: number; alumni: number; dualMembers: number; mentors: number };
  growth: { year: number; students: number; alumni: number }[];
  levels: { label: string; count: number }[];
  mentorship: { mentors: number; byIndustry: { industry: string; count: number }[] };
  advocacy: { activeCampaigns: number; openIssues: number };
};

const useStyles = makeStyles((t) => ({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
  cell: { flexGrow: 1, minWidth: 130, gap: 2 },
  value: { fontSize: t.type.title, fontWeight: "800", color: t.colours.heading },
  label: { fontSize: t.type.small, color: t.colours.muted },
}));

export default function InsightsScreen() {
  const styles = useStyles();
  const theme = useTheme();
  const state = useApi<Insights>("/patron/insights");
  return (
    <Loaded state={state} what="the membership figures">
      {(data) => (
        <Screen scroll>
          <Heading>Membership in numbers</Heading>
          <Card>
            <View style={styles.grid}>
              {(
                [
                  ["Members in all", data.overview.totalMembers],
                  ["Students", data.overview.students],
                  ["Graduates", data.overview.alumni],
                  ["Mentors", data.overview.mentors],
                  ["Campaigns running", data.advocacy.activeCampaigns],
                  ["Issues open", data.advocacy.openIssues],
                ] as const
              ).map(([label, value]) => (
                <View key={label} style={styles.cell} accessible accessibilityLabel={`${label}: ${value}`}>
                  <Text style={styles.value}>{value.toLocaleString()}</Text>
                  <Text style={styles.label}>{label}</Text>
                </View>
              ))}
            </View>
          </Card>

          <SectionHeader title="Students by level" />
          <Card>
            <Bars rows={data.levels.map((l) => ({ label: l.label, amount: l.count }))} />
          </Card>

          <SectionHeader title="New members each year" />
          <Card>
            <Bars
              colour={theme.colours.success}
              rows={data.growth.map((g) => ({ label: String(g.year), amount: g.students + g.alumni, display: `${g.students} admitted · ${g.alumni} graduated` }))}
            />
          </Card>

          {data.mentorship.byIndustry.length > 0 && (
            <>
              <SectionHeader title="Mentors by industry" />
              <Card>
                <Bars colour={theme.colours.warning} rows={data.mentorship.byIndustry.map((m) => ({ label: m.industry, amount: m.count }))} />
              </Card>
            </>
          )}
        </Screen>
      )}
    </Loaded>
  );
}
