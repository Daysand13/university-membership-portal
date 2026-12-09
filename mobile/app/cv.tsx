import { useEffect, useState } from "react";
import { View } from "react-native";
import { useApi, useRefreshOnReturn } from "../src/data/useApi";
import { makeStyles } from "../src/a11y/preferences";
import { Body, Button, Card, Heading } from "../src/ui/components";
import { FormAlert, TextField } from "../src/ui/form";
import { SectionHeader, StatusPill } from "../src/ui/kit";
import { EntryList, SignatureField, type FieldSpec } from "../src/ui/editors";
import { FormScreen, Loaded, useSend } from "../src/ui/loaded";
import { Text } from "../src/ui/Text";
import { openFile } from "../src/services/files";
import { startPayment } from "../src/services/pay";
import { spacing } from "../src/theme";

/**
 * The CV builder: write it here, section by section, and download it as
 * an accessible PDF. Downloading is paid for once a year, through
 * Paystack in the app; writing and saving are free.
 */

type Cv = {
  headline: string;
  summary: string;
  contactEmail: string;
  contactPhone: string;
  location: string;
  education: Record<string, unknown>[];
  experience: Record<string, unknown>[];
  skills: Record<string, unknown>[];
  languages: Record<string, unknown>[];
  activities: Record<string, unknown>[];
  referees: Record<string, unknown>[];
  signatureKind: string;
  signatureData: string;
};
type CvState = { cv: Cv; paid: boolean; paidUntil: string | null; price: string; ready: boolean };

const DATED: FieldSpec[] = [
  { key: "startMonth", label: "Started", kind: "month" },
  { key: "current", label: "I'm still here", kind: "check" },
  { key: "endMonth", label: "Finished", kind: "month", hiddenWhen: "current" },
];
const EDUCATION: FieldSpec[] = [
  { key: "institution", label: "School or university", required: true },
  { key: "qualification", label: "Qualification", hint: "For example: BEd Special Education" },
  ...DATED,
  { key: "details", label: "Details", kind: "multiline", hint: "Optional: honours, a project, a thesis." },
];
const EXPERIENCE: FieldSpec[] = [
  { key: "role", label: "Role", required: true },
  { key: "organisation", label: "Organisation" },
  ...DATED,
  { key: "details", label: "What you did", kind: "multiline" },
];
const SIMPLE = (label: string, note: string): FieldSpec[] => [
  { key: "label", label, required: true },
  { key: "note", label: note },
];
const REFEREES: FieldSpec[] = [
  { key: "name", label: "Name", required: true },
  { key: "position", label: "Position" },
  { key: "organisation", label: "Organisation" },
  { key: "email", label: "Email", kind: "email" },
  { key: "phone", label: "Phone", kind: "phone" },
];

const dateFormat = new Intl.DateTimeFormat("en-GH", { day: "numeric", month: "long", year: "numeric" });

const useStyles = makeStyles((t) => ({
  muted: { fontSize: t.type.small, color: t.colours.muted, lineHeight: t.type.small * 1.5 },
}));

export default function CvScreen() {
  const state = useApi<CvState>("/cv");
  useRefreshOnReturn(state.refresh);
  return <Loaded state={state} what="your CV">{(data) => <CvEditor data={data} refresh={state.refresh} />}</Loaded>;
}

function CvEditor({ data, refresh }: { data: CvState; refresh: () => Promise<void> }) {
  const styles = useStyles();
  const { busy, problem, errors, send, setProblem } = useSend();
  const [cv, setCv] = useState<Cv>(data.cv);
  const [saved, setSaved] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const [changed, setChanged] = useState(false);

  useEffect(() => setCv(data.cv), [data.cv]);

  const set = <K extends keyof Cv>(key: K, value: Cv[K]) => {
    setCv((c) => ({ ...c, [key]: value }));
    setChanged(true);
    setSaved(null);
  };

  const save = async (): Promise<boolean> => {
    const reply = await send<{ message: string; ready: boolean }>("/cv", cv);
    if (!reply) return false;
    setChanged(false);
    setSaved(reply.message);
    return true;
  };

  const download = async () => {
    if (changed && !(await save())) return;
    setOpening(true);
    try {
      if (data.paid) await openFile("cv", "", "CV");
      else await startPayment({ for: "cv" }, "Pay for your CV");
    } catch (err) {
      setProblem(err instanceof Error ? err.message : "That didn't work. Please try again.");
    } finally {
      setOpening(false);
      void refresh();
    }
  };

  const listProps = (key: "education" | "experience" | "skills" | "languages" | "activities" | "referees") => ({
    entries: cv[key],
    onChange: (next: Record<string, unknown>[]) => set(key, next),
    errors,
    prefix: key,
  });

  return (
    <FormScreen>
      <Heading>CV builder</Heading>
      <Card>
        {data.paid ? (
          <StatusPill label={`Downloads paid until ${data.paidUntil ? dateFormat.format(new Date(data.paidUntil)) : "next year"}`} tone="good" icon="checkmark-circle" />
        ) : (
          <Text style={styles.muted}>Writing and saving are free. Downloading the PDF costs {data.price}.</Text>
        )}
        <Button
          label={data.paid ? "Save and open my CV" : `Save, and pay ${data.price} to download`}
          busy={opening}
          disabled={busy}
          onPress={() => void download()}
          accessibilityHint={data.paid ? "Opens the PDF in your phone's viewer" : "Opens Paystack's secure checkout"}
        />
      </Card>

      <SectionHeader title="About you" />
      <TextField label="Headline" hint="One line: what you do or are aiming for." value={cv.headline} onChange={(v) => set("headline", v)} error={errors.headline} />
      <TextField label="Summary" value={cv.summary} onChange={(v) => set("summary", v)} multiline maxLength={1200} error={errors.summary} />
      <TextField label="Email" value={cv.contactEmail} onChange={(v) => set("contactEmail", v)} keyboardType="email-address" autoCapitalize="none" error={errors.contactEmail} />
      <TextField label="Phone" value={cv.contactPhone} onChange={(v) => set("contactPhone", v)} keyboardType="phone-pad" error={errors.contactPhone} />
      <TextField label="Where you live" value={cv.location} onChange={(v) => set("location", v)} error={errors.location} />

      <SectionHeader title="Education" />
      <EntryList noun="school" fields={EDUCATION} blank={{ institution: "", qualification: "", details: "", startMonth: "", endMonth: "", current: false }} max={12} title={(e) => String(e.institution ?? "")} {...listProps("education")} />

      <SectionHeader title="Experience" />
      <EntryList noun="role" fields={EXPERIENCE} blank={{ role: "", organisation: "", details: "", startMonth: "", endMonth: "", current: false }} max={20} title={(e) => [e.role, e.organisation].filter(Boolean).join(", ")} {...listProps("experience")} />

      <SectionHeader title="Skills" />
      <EntryList noun="skill" fields={SIMPLE("Skill", "Level or detail (optional)")} blank={{ label: "", note: "" }} max={30} title={(e) => String(e.label ?? "")} {...listProps("skills")} />

      <SectionHeader title="Languages" />
      <EntryList noun="language" fields={SIMPLE("Language", "How well (optional)")} blank={{ label: "", note: "" }} max={12} title={(e) => String(e.label ?? "")} {...listProps("languages")} />

      <SectionHeader title="Activities" />
      <EntryList noun="activity" fields={SIMPLE("Club, society or role", "Detail (optional)")} blank={{ label: "", note: "" }} max={20} title={(e) => String(e.label ?? "")} {...listProps("activities")} />

      <SectionHeader title="Referees" />
      <EntryList noun="referee" fields={REFEREES} blank={{ name: "", position: "", organisation: "", email: "", phone: "" }} max={4} title={(e) => String(e.name ?? "")} {...listProps("referees")} />

      <SectionHeader title="Signing" />
      <SignatureField
        kind={cv.signatureKind}
        data={cv.signatureData}
        onChange={(kind, signature) => {
          setCv((c) => ({ ...c, signatureKind: kind, signatureData: signature }));
          setChanged(true);
        }}
        error={errors.signatureData}
      />

      <View style={{ gap: spacing.sm }}>
        <FormAlert message={problem} />
        {saved && (
          <Text accessibilityLiveRegion="polite" style={styles.muted}>
            {saved}
          </Text>
        )}
        <Button label="Save my CV" busy={busy} onPress={() => void save()} />
      </View>
    </FormScreen>
  );
}
