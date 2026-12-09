import { View } from "react-native";
import { makeStyles } from "../a11y/preferences";
import { Button, Card } from "./components";
import { CheckField, RadioGroup, SelectField, TextField } from "./form";
import { Text } from "./Text";
import { spacing } from "../theme";

/**
 * Editors shared by the CV builder and the letter writer: a month and year
 * picked rather than typed, a repeating list of entries, and a signature
 * that needs no steady hand.
 */

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const useStyles = makeStyles((t) => ({
  pair: { flexDirection: "row", gap: spacing.sm },
  half: { flex: 1 },
  entryTitle: { fontSize: t.type.subheading, fontWeight: "800", color: t.colours.heading },
  muted: { fontSize: t.type.small, color: t.colours.muted, lineHeight: t.type.small * 1.5 },
}));

/** "2024-09", as the website stores it; empty for none. */
export function MonthField({ label, value, onChange, error }: { label: string; value: string; onChange: (v: string) => void; error?: string[] }) {
  const styles = useStyles();
  const [year = "", month = ""] = value ? value.split("-") : [];
  const thisYear = new Date().getFullYear();
  const years = Array.from({ length: 60 }, (_, i) => String(thisYear + 6 - i));
  const set = (y: string, m: string) => onChange(y && m ? `${y}-${m}` : y ? `${y}-01` : "");
  return (
    <View style={styles.pair}>
      <View style={styles.half}>
        <SelectField
          label={`${label}: month`}
          value={month}
          options={MONTHS.map((name, i) => ({ value: String(i + 1).padStart(2, "0"), label: name }))}
          onChange={(m) => set(year || String(thisYear), m)}
          error={error}
        />
      </View>
      <View style={styles.half}>
        <SelectField label={`${label}: year`} value={year} options={years} onChange={(y) => set(y, month || "01")} />
      </View>
    </View>
  );
}

export type FieldSpec = {
  key: string;
  label: string;
  kind?: "text" | "multiline" | "month" | "check" | "email" | "phone";
  required?: boolean;
  hint?: string;
  /** Only shown when this other field is false (an end date when it isn't still going on). */
  hiddenWhen?: string;
};

type Entry = Record<string, unknown>;

/** A section of entries - schools, jobs, referees - each edited in place, with add and remove. */
export function EntryList({
  noun,
  entries,
  fields,
  blank,
  onChange,
  errors,
  prefix,
  max,
  title,
}: {
  noun: string;
  entries: Entry[];
  fields: FieldSpec[];
  blank: Entry;
  onChange: (next: Entry[]) => void;
  errors: Record<string, string[]>;
  /** The section's name in the server's error keys, as in "education.0.institution". */
  prefix: string;
  max: number;
  title: (entry: Entry) => string;
}) {
  const styles = useStyles();
  const update = (i: number, key: string, value: unknown) => onChange(entries.map((e, j) => (j === i ? { ...e, [key]: value } : e)));

  return (
    <View style={{ gap: spacing.md }}>
      {entries.map((entry, i) => (
        <Card key={i}>
          <Text accessibilityRole="header" style={styles.entryTitle}>
            {title(entry) || `New ${noun}`}
          </Text>
          {fields.map((f) => {
            if (f.hiddenWhen && entry[f.hiddenWhen] === true) return null;
            const error = errors[`${prefix}.${i}.${f.key}`];
            const value = entry[f.key];
            if (f.kind === "check") {
              return <CheckField key={f.key} label={f.label} checked={value === true} onChange={(v) => update(i, f.key, v)} error={error} />;
            }
            if (f.kind === "month") {
              return <MonthField key={f.key} label={f.label} value={typeof value === "string" ? value : ""} onChange={(v) => update(i, f.key, v)} error={error} />;
            }
            return (
              <TextField
                key={f.key}
                label={f.label}
                hint={f.hint}
                required={f.required}
                value={typeof value === "string" ? value : ""}
                onChange={(v) => update(i, f.key, v)}
                multiline={f.kind === "multiline"}
                keyboardType={f.kind === "email" ? "email-address" : f.kind === "phone" ? "phone-pad" : "default"}
                autoCapitalize={f.kind === "email" ? "none" : undefined}
                error={error}
              />
            );
          })}
          <Button label={`Remove this ${noun}`} variant="outline" onPress={() => onChange(entries.filter((_, j) => j !== i))} />
        </Card>
      ))}
      {entries.length < max && <Button label={`Add ${entries.length ? "another" : "a"} ${noun}`} variant="outline" onPress={() => onChange([...entries, { ...blank }])} />}
    </View>
  );
}

/**
 * Signing. Typed initials, or none; a signature drawn on the website is
 * kept as it is, and can be replaced by initials here.
 */
export function SignatureField({
  kind,
  data,
  onChange,
  error,
}: {
  kind: string;
  data: string;
  onChange: (kind: string, data: string) => void;
  error?: string[];
}) {
  const styles = useStyles();
  const options = [
    { value: "NONE", label: "Don't sign it" },
    { value: "TYPED", label: "Sign with my initials", hint: "Printed in a handwriting style." },
    ...(kind === "DRAWN" ? [{ value: "DRAWN", label: "Keep the signature I drew", hint: "Drawn on the website." }] : []),
  ];
  return (
    <View style={{ gap: spacing.sm }}>
      <RadioGroup label="Signature" value={kind} options={options} onChange={(k) => onChange(k, k === "DRAWN" ? data : k === "TYPED" && kind === "TYPED" ? data : "")} />
      {kind === "TYPED" && (
        <TextField label="Your initials" value={data} onChange={(v) => onChange("TYPED", v)} maxLength={40} autoCapitalize="characters" required error={error} />
      )}
      {kind !== "TYPED" && error ? <Text style={styles.muted}>{error[0]}</Text> : null}
    </View>
  );
}
