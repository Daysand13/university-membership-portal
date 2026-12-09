import { useEffect, useState } from "react";
import { View } from "react-native";
import { useApi } from "../src/data/useApi";
import { useAuth } from "../src/auth/AuthContext";
import { makeStyles } from "../src/a11y/preferences";
import { Body, Button, Card, Heading } from "../src/ui/components";
import { CheckField, FormAlert, TextField } from "../src/ui/form";
import { FormScreen, Loaded, saidDone, useSend } from "../src/ui/loaded";
import { Text } from "../src/ui/Text";
import { spacing } from "../src/theme";

/** A graduate's mentoring: whether they take students, how many at once, and when they're free. */

type Mentoring = {
  settings: { willingToMentor: boolean; mentorAvailability: string; mentorCapacity: number };
  metrics: { activeMentees: number; totalMentees: number; pendingRequests: number; sessionsCompleted: number };
};

const useStyles = makeStyles((t) => ({
  stats: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
  stat: { flexGrow: 1, minWidth: 130, gap: 2 },
  value: { fontSize: t.type.title, fontWeight: "800", color: t.colours.heading },
  label: { fontSize: t.type.small, color: t.colours.muted },
}));

export default function MentoringScreen() {
  const styles = useStyles();
  const { refreshMe } = useAuth();
  const state = useApi<Mentoring>("/mentoring");
  const { busy, problem, errors, send } = useSend();
  const [willing, setWilling] = useState(false);
  const [availability, setAvailability] = useState("");
  const [capacity, setCapacity] = useState("3");

  useEffect(() => {
    if (!state.data) return;
    setWilling(state.data.settings.willingToMentor);
    setAvailability(state.data.settings.mentorAvailability);
    setCapacity(String(state.data.settings.mentorCapacity));
  }, [state.data]);

  const save = async () => {
    const reply = await send("/mentoring", { willingToMentor: willing, mentorAvailability: availability, mentorCapacity: capacity });
    if (!reply) return;
    await Promise.all([state.refresh(), refreshMe()]);
    saidDone(willing ? "Saved. Students can find you in Find a mentor." : "Saved. Students won't be able to ask you for now.");
  };

  return (
    <Loaded state={state} what="your mentoring">
      {(data) => (
        <FormScreen>
          <Heading>My mentoring</Heading>
          <Card>
            <View style={styles.stats}>
              {[
                ["Students now", data.metrics.activeMentees],
                ["Waiting for your answer", data.metrics.pendingRequests],
                ["Students so far", data.metrics.totalMentees],
                ["Sessions held", data.metrics.sessionsCompleted],
              ].map(([label, value]) => (
                <View key={label as string} style={styles.stat} accessible accessibilityLabel={`${label}: ${value}`}>
                  <Text style={styles.value}>{String(value)}</Text>
                  <Text style={styles.label}>{label}</Text>
                </View>
              ))}
            </View>
          </Card>

          <CheckField
            label="I'm happy to mentor students"
            hint="When this is on, students can read about you and ask you to mentor them."
            checked={willing}
            onChange={setWilling}
            error={errors.willingToMentor}
          />
          {willing && (
            <>
              <TextField
                label="How many students at once?"
                value={capacity}
                onChange={setCapacity}
                keyboardType="number-pad"
                required
                error={errors.mentorCapacity}
              />
              <TextField
                label="When you're usually free"
                hint="For example: weekday evenings, or Saturday mornings."
                value={availability}
                onChange={setAvailability}
                error={errors.mentorAvailability}
              />
            </>
          )}
          <Body muted>Requests from students appear in Mentorship, where you can accept or decline them.</Body>
          <FormAlert message={problem} />
          <Button label="Save" busy={busy} onPress={() => void save()} />
        </FormScreen>
      )}
    </Loaded>
  );
}
