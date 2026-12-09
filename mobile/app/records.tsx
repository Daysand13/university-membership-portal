import { useState } from "react";
import { useApi, useRefreshOnReturn } from "../src/data/useApi";
import { makeStyles } from "../src/a11y/preferences";
import { Body, Button, Card, Heading } from "../src/ui/components";
import { FormAlert, SelectField, TextField } from "../src/ui/form";
import { SectionHeader, StatusPill } from "../src/ui/kit";
import { confirmFirst, FormScreen, Loaded, useSend } from "../src/ui/loaded";
import { Text } from "../src/ui/Text";

/**
 * A graduate's record with the association: how they graduated, every
 * programme on file, their earlier qualifications, and any application to
 * study again.
 */

type Records = {
  graduation: { programme: string; graduationYear: number };
  records: {
    id: string;
    programme: string;
    status: string;
    track: string | null;
    level: string | null;
    campus: string | null;
    academicDepartment: string | null;
    indexNumber: string | null;
    yearOfAdmission: number | null;
    graduatedAt: string | null;
  }[];
  priorProgrammes: {
    qualifications: string[];
    setsGraduation: boolean;
    items: { id: string; qualification: string; programme: string; institution: string; yearCompleted: number | null }[];
  } | null;
  applications: { id: string; status: string; programme: string; level: string | null; indexNumber: string | null; submittedAt: string }[];
};

const dateFormat = new Intl.DateTimeFormat("en-GH", { day: "numeric", month: "long", year: "numeric" });
const BLANK = { qualification: "", programme: "", institution: "University of Education, Winneba", yearCompleted: "" };

const useStyles = makeStyles((t) => ({
  title: { fontSize: t.type.subheading, fontWeight: "800", color: t.colours.heading },
  muted: { fontSize: t.type.small, color: t.colours.muted, lineHeight: t.type.small * 1.5 },
}));

export default function RecordsScreen() {
  const styles = useStyles();
  const state = useApi<Records>("/alumni/records");
  useRefreshOnReturn(state.refresh);
  const { busy, problem, errors, send } = useSend();
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(BLANK);

  const add = async () => {
    if (await send("/alumni/records", { action: "add", ...form })) {
      setForm(BLANK);
      setAdding(false);
      await state.refresh();
    }
  };
  const remove = (id: string) =>
    confirmFirst("Remove this programme?", "You can add it again later.", "Remove", async () => {
      if (await send("/alumni/records", { action: "remove", id })) await state.refresh();
    });

  return (
    <Loaded state={state} what="your records">
      {(data) => (
        <FormScreen>
          <Heading>My records</Heading>
          <Card>
            <Text style={styles.muted}>Graduated</Text>
            <Text style={styles.title}>{data.graduation.programme}</Text>
            <Text style={styles.muted}>Class of {data.graduation.graduationYear}</Text>
          </Card>

          {data.records.length > 0 && <SectionHeader title="Programmes on file" />}
          {data.records.map((r) => (
            <Card key={r.id}>
              <Text style={styles.title}>{r.programme}</Text>
              <StatusPill label={r.status} tone="gold" />
              <Text style={styles.muted}>
                {[r.track, r.level, r.campus, r.academicDepartment, r.indexNumber ? `Index ${r.indexNumber}` : null, r.yearOfAdmission ? `Admitted ${r.yearOfAdmission}` : null]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
              {r.graduatedAt ? <Text style={styles.muted}>Graduated {dateFormat.format(new Date(r.graduatedAt))}</Text> : null}
            </Card>
          ))}

          {data.priorProgrammes && (
            <>
              <SectionHeader title="Earlier qualifications" />
              <Body muted>
                Qualifications from before you joined the association.
                {data.priorProgrammes.setsGraduation ? " The most recent one sets your graduation year." : ""}
              </Body>
              {data.priorProgrammes.items.map((p) => (
                <Card key={p.id}>
                  <Text style={styles.title}>{p.qualification}, {p.programme}</Text>
                  <Text style={styles.muted}>
                    {p.institution}
                    {p.yearCompleted ? ` · ${p.yearCompleted}` : ""}
                  </Text>
                  <Button label="Remove" variant="outline" onPress={() => remove(p.id)} />
                </Card>
              ))}
              {adding ? (
                <Card>
                  <SelectField
                    label="Qualification"
                    value={form.qualification}
                    options={data.priorProgrammes.qualifications}
                    onChange={(v) => setForm({ ...form, qualification: v })}
                    required
                    error={errors.qualification}
                  />
                  <TextField label="Programme" value={form.programme} onChange={(v) => setForm({ ...form, programme: v })} required error={errors.programme} />
                  <TextField label="University or college" value={form.institution} onChange={(v) => setForm({ ...form, institution: v })} required error={errors.institution} />
                  <TextField label="Year completed" value={form.yearCompleted} onChange={(v) => setForm({ ...form, yearCompleted: v })} keyboardType="number-pad" maxLength={4} error={errors.yearCompleted} />
                  <FormAlert message={problem} />
                  <Button label="Add it" busy={busy} onPress={() => void add()} />
                  <Button label="Cancel" variant="outline" onPress={() => setAdding(false)} />
                </Card>
              ) : (
                <Button label="Add an earlier qualification" variant="outline" onPress={() => setAdding(true)} />
              )}
            </>
          )}

          {data.applications.length > 0 && <SectionHeader title="Registering to study again" />}
          {data.applications.map((a) => (
            <Card key={a.id}>
              <Text style={styles.title}>{a.programme}</Text>
              <StatusPill label={a.status} tone="gold" />
              <Text style={styles.muted}>Sent {dateFormat.format(new Date(a.submittedAt))}</Text>
            </Card>
          ))}
          {!adding && <FormAlert message={problem} />}
        </FormScreen>
      )}
    </Loaded>
  );
}
