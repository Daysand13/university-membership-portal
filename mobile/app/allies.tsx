import { useEffect, useState } from "react";
import { View } from "react-native";
import { useApi } from "../src/data/useApi";
import { openLink } from "../src/services/open";
import { useAuth } from "../src/auth/AuthContext";
import { makeStyles } from "../src/a11y/preferences";
import { Body, Button, Card, Heading } from "../src/ui/components";
import { CheckField, FormAlert, RadioGroup, TextField } from "../src/ui/form";
import { Avatar, SectionHeader } from "../src/ui/kit";
import { FormScreen, Loaded, saidDone, useSend } from "../src/ui/loaded";
import { Text } from "../src/ui/Text";
import { spacing } from "../src/theme";

/** The people and organisations who stand with the association, and joining them. */

type Allies = {
  stats: { corporateAllies: number; individualChampions: number; campaignsSupported: number; advocacyReach: number };
  partnershipEmail: string | null;
  types: { value: string; label: string }[];
  allies: {
    id: string;
    name: string;
    type: string;
    role: string | null;
    organization: string | null;
    sector: string | null;
    statement: string | null;
    imageUrl: string | null;
    websiteUrl: string | null;
  }[];
};

const useStyles = makeStyles((t) => ({
  stats: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
  stat: { flexGrow: 1, minWidth: 120, gap: 2 },
  value: { fontSize: t.type.title, fontWeight: "800", color: t.colours.heading },
  label: { fontSize: t.type.small, color: t.colours.muted },
  person: { flexDirection: "row", gap: spacing.md, alignItems: "center" },
  personText: { flex: 1, gap: 2 },
  name: { fontSize: t.type.subheading, fontWeight: "800", color: t.colours.heading },
}));

export default function AlliesScreen() {
  const styles = useStyles();
  const { identity } = useAuth();
  const state = useApi<Allies>("/pages/allies", { cacheKey: "page-allies" });
  const { busy, problem, errors, send } = useSend();
  const [form, setForm] = useState({ fullName: "", email: "", type: "INDIVIDUAL", organization: "" });
  const [listed, setListed] = useState(false);

  useEffect(() => {
    if (identity) setForm((f) => ({ ...f, fullName: f.fullName || identity.name }));
  }, [identity]);

  const join = async () => {
    const reply = await send<{ message: string }>("/pages/allies", { ...form, wantsListing: listed });
    if (reply) saidDone(reply.message);
  };

  return (
    <Loaded state={state} what="our allies">
      {(data) => (
        <FormScreen>
          <Heading>Allies</Heading>
          <Body muted>People and organisations who stand with students with special needs at UEW.</Body>
          <Card>
            <View style={styles.stats}>
              {[
                [data.stats.corporateAllies, "Organisations"],
                [data.stats.individualChampions, "Individual champions"],
                [data.stats.campaignsSupported, "Campaigns backed"],
                [data.stats.advocacyReach, "People reached"],
              ].map(([value, label]) => (
                <View key={String(label)} style={styles.stat} accessible accessibilityLabel={`${label}: ${value}`}>
                  <Text style={styles.value}>{Number(value).toLocaleString()}</Text>
                  <Text style={styles.label}>{label}</Text>
                </View>
              ))}
            </View>
          </Card>

          {data.allies.map((a) => (
            <Card key={a.id} onPress={a.websiteUrl ? () => openLink(a.websiteUrl as string) : undefined} accessibilityHint={a.websiteUrl ? `Opens ${a.name}'s website` : undefined}>
              <View style={styles.person}>
                <Avatar name={a.name} photoUrl={a.imageUrl} size={56} />
                <View style={styles.personText}>
                  <Text style={styles.name}>{a.name}</Text>
                  <Text style={styles.label}>{[a.role, a.organization, a.sector].filter(Boolean).join(" · ")}</Text>
                </View>
              </View>
              {a.statement ? <Body>&ldquo;{a.statement}&rdquo;</Body> : null}
            </Card>
          ))}

          <SectionHeader title="Become an ally" />
          <RadioGroup label="You're joining as" value={form.type} onChange={(v) => setForm({ ...form, type: v })} options={data.types} error={errors.type} />
          <TextField label="Full name" value={form.fullName} onChange={(v) => setForm({ ...form, fullName: v })} required error={errors.fullName} />
          <TextField label="Email" value={form.email} onChange={(v) => setForm({ ...form, email: v })} keyboardType="email-address" autoCapitalize="none" required error={errors.email} />
          {form.type === "CORPORATE" && (
            <TextField label="Organisation" value={form.organization} onChange={(v) => setForm({ ...form, organization: v })} error={errors.organization} />
          )}
          <CheckField label="List me on the Allies page" hint="The executive reviews it first." checked={listed} onChange={setListed} />
          <FormAlert message={problem} />
          <Button label="Join as an ally" busy={busy} onPress={() => void join()} />
          {data.partnershipEmail ? <Body muted>For partnerships, write to {data.partnershipEmail}.</Body> : null}
        </FormScreen>
      )}
    </Loaded>
  );
}
