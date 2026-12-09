import { View } from "react-native";
import { useApi } from "../src/data/useApi";
import { makeStyles } from "../src/a11y/preferences";
import { Body, Card, Heading, Screen } from "../src/ui/components";
import { ListGroup, ListRow } from "../src/ui/kit";
import { Loaded } from "../src/ui/loaded";
import { Text } from "../src/ui/Text";
import { spacing } from "../src/theme";

/** A student's academic record with the association, as the office holds it. */

type Academic = {
  academic: { label: string; value: string | null }[];
  specialNeedsCategory: string | null;
  specificSupportNeeds: string | null;
  documents: { passportPhoto: boolean; medicalReport: boolean };
};

const useStyles = makeStyles((t) => ({
  row: { flexDirection: "row", justifyContent: "space-between", gap: spacing.md, paddingVertical: spacing.sm, borderBottomWidth: t.border, borderBottomColor: t.colours.line },
  label: { fontSize: t.type.small, color: t.colours.muted, flex: 1 },
  value: { fontSize: t.type.body, color: t.colours.ink, fontWeight: "600", flex: 1.4, textAlign: "right" },
}));

export default function AcademicScreen() {
  const styles = useStyles();
  const state = useApi<Academic>("/academic");
  return (
    <Loaded state={state} what="your academic record">
      {(data) => (
        <Screen scroll>
          <Heading>Academic record</Heading>
          <Body muted>If anything here is wrong, ask the office to correct it.</Body>
          <Card>
            {data.academic.map((row) => (
              <View key={row.label} style={styles.row} accessible accessibilityLabel={`${row.label}: ${row.value ?? "not recorded"}`}>
                <Text style={styles.label}>{row.label}</Text>
                <Text style={styles.value}>{row.value ?? "Not recorded"}</Text>
              </View>
            ))}
          </Card>

          <Heading level={2}>Support needs</Heading>
          <Card>
            <Text style={styles.label}>Category</Text>
            <Text style={styles.value}>{data.specialNeedsCategory ?? "Not recorded"}</Text>
            {data.specificSupportNeeds ? <Body>{data.specificSupportNeeds}</Body> : null}
          </Card>

          <Heading level={2}>Documents on file</Heading>
          <ListGroup>
            <ListRow
              icon={data.documents.passportPhoto ? "checkmark-circle" : "alert-circle"}
              tone={data.documents.passportPhoto ? "green" : "orange"}
              title="Passport photo"
              subtitle={data.documents.passportPhoto ? "On file" : "Not on file yet"}
            />
            <ListRow
              icon={data.documents.medicalReport ? "checkmark-circle" : "alert-circle"}
              tone={data.documents.medicalReport ? "green" : "orange"}
              title="Medical report"
              subtitle={data.documents.medicalReport ? "On file" : "Not on file yet"}
            />
          </ListGroup>
        </Screen>
      )}
    </Loaded>
  );
}
