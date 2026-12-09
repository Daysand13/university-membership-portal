import { useEffect, useState } from "react";
import { Linking, View } from "react-native";
import { useApi } from "../src/data/useApi";
import { openLink } from "../src/services/open";
import { useAuth } from "../src/auth/AuthContext";
import { makeStyles } from "../src/a11y/preferences";
import { Body, Button, Card, CoverImage, Heading } from "../src/ui/components";
import { FormAlert, RadioGroup, SelectField, TextField } from "../src/ui/form";
import { SectionHeader, StatusPill } from "../src/ui/kit";
import { FormScreen, Loaded, saidDone, useSend } from "../src/ui/loaded";
import { Text } from "../src/ui/Text";
import { spacing } from "../src/theme";

/**
 * Assistive technology and how to use it: software the association
 * recommends, short tutorials, and asking for a tool or a tutorial that
 * isn't here.
 */

type Tech = {
  telegramUrl: string | null;
  supportEmail: string | null;
  categories: { value: string; label: string }[];
  requestKinds: { value: string; label: string; hint: string }[];
  operatingSystems: string[];
  software: { id: string; name: string; logoUrl: string | null; category: string; platforms: string[]; description: string; isFree: boolean; telegramUrl: string | null; websiteUrl: string | null }[];
  tutorials: { id: string; title: string; description: string; source: string; youtubeId: string | null; url: string; thumbnailUrl: string | null; category: string | null; duration: string | null }[];
};

const useStyles = makeStyles((t) => ({
  title: { fontSize: t.type.subheading, fontWeight: "800", color: t.colours.heading },
  muted: { fontSize: t.type.small, color: t.colours.muted, lineHeight: t.type.small * 1.5 },
  tabs: { flexDirection: "row", gap: spacing.sm },
  tab: { flex: 1 },
}));

export default function TechScreen() {
  const styles = useStyles();
  const { identity, me } = useAuth();
  const state = useApi<Tech>("/pages/tech", { cacheKey: "page-tech" });
  const { busy, problem, errors, send } = useSend();
  const [view, setView] = useState<"software" | "tutorials" | "ask">("software");
  const [form, setForm] = useState({ kind: "SOFTWARE", fullName: "", email: "", topic: "", category: "", operatingSystem: "", notes: "" });

  useEffect(() => {
    if (!identity) return;
    const email = me?.audience === "MEMBER" ? me.profile.email : "";
    setForm((f) => ({ ...f, fullName: f.fullName || identity.name, email: f.email || email }));
  }, [identity, me]);

  const set = (key: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [key]: v }));
  const ask = async () => {
    const reply = await send<{ message: string }>("/pages/tech", form);
    if (!reply) return;
    setForm((f) => ({ ...f, topic: "", notes: "" }));
    saidDone(reply.message);
  };

  return (
    <Loaded state={state} what="tech and tutorials">
      {(data) => (
        <FormScreen>
          <Heading>Tech & tutorials</Heading>
          <View style={styles.tabs} accessibilityRole="tablist">
            {(
              [
                ["software", "Software"],
                ["tutorials", "Tutorials"],
                ["ask", "Ask for one"],
              ] as const
            ).map(([key, label]) => (
              <View key={key} style={styles.tab}>
                <Button label={label} variant={view === key ? "primary" : "outline"} onPress={() => setView(key)} />
              </View>
            ))}
          </View>

          {view === "software" &&
            data.software.map((s) => (
              <Card key={s.id}>
                <Text accessibilityRole="header" style={styles.title}>
                  {s.name}
                </Text>
                <StatusPill label={s.isFree ? "Free" : "Paid"} tone={s.isFree ? "good" : "gold"} />
                <Text style={styles.muted}>
                  {s.category}
                  {s.platforms.length ? ` · ${s.platforms.join(", ")}` : ""}
                </Text>
                <Body>{s.description}</Body>
                {s.telegramUrl ? <Button label="Get it on Telegram" variant="outline" onPress={() => openLink(s.telegramUrl as string)} /> : null}
                {s.websiteUrl ? <Button label={`${s.name}'s website`} variant="outline" onPress={() => openLink(s.websiteUrl as string)} /> : null}
              </Card>
            ))}

          {view === "tutorials" &&
            data.tutorials.map((t) => (
              <Card key={t.id} onPress={() => openLink(t.url)} accessibilityHint={t.youtubeId ? "Plays it in YouTube" : "Opens the tutorial"}>
                {t.thumbnailUrl ? <CoverImage url={t.thumbnailUrl} /> : null}
                <Text style={styles.title}>{t.title}</Text>
                <Text style={styles.muted}>{[t.source, t.category, t.duration].filter(Boolean).join(" · ")}</Text>
                <Body>{t.description}</Body>
              </Card>
            ))}

          {view === "ask" && (
            <>
              <Body muted>Need a tool or a walk-through that isn't here? Tell the association.</Body>
              <RadioGroup label="What do you need?" value={form.kind} onChange={set("kind")} options={data.requestKinds} error={errors.kind} />
              <TextField label="Your name" value={form.fullName} onChange={set("fullName")} required error={errors.fullName} />
              <TextField label="Your email" value={form.email} onChange={set("email")} keyboardType="email-address" autoCapitalize="none" required error={errors.email} />
              <TextField label={form.kind === "SOFTWARE" ? "Which software, or what it should do" : "What the tutorial should show"} value={form.topic} onChange={set("topic")} required error={errors.topic} />
              <SelectField label="Kind of need" value={form.category} options={data.categories} onChange={set("category")} required error={errors.category} />
              {form.kind === "SOFTWARE" && (
                <SelectField label="Your device" value={form.operatingSystem} options={data.operatingSystems} onChange={set("operatingSystem")} required error={errors.operatingSystem} />
              )}
              <TextField label="Anything else (optional)" value={form.notes} onChange={set("notes")} multiline error={errors.notes} />
              <FormAlert message={problem} />
              <Button label="Send" busy={busy} onPress={() => void ask()} />
            </>
          )}

          {(data.telegramUrl || data.supportEmail) && (
            <Card>
              <Text style={styles.muted}>Help with any of these</Text>
              {data.telegramUrl ? <Button label="The association's Telegram channel" variant="outline" onPress={() => openLink(data.telegramUrl as string)} /> : null}
              {data.supportEmail ? <Button label={`Email ${data.supportEmail}`} variant="outline" onPress={() => void Linking.openURL(`mailto:${data.supportEmail}`)} /> : null}
            </Card>
          )}
        </FormScreen>
      )}
    </Loaded>
  );
}
