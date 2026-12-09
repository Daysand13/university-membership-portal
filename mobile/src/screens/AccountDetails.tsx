import { useEffect, useState } from "react";
import { Redirect } from "expo-router";
import { useApi } from "../data/useApi";
import { useAuth } from "../auth/AuthContext";
import { Body, Button, Heading } from "../ui/components";
import { CheckField, FormAlert, SelectField, TextField } from "../ui/form";
import { SectionHeader } from "../ui/kit";
import { FormScreen, Loaded, saidDone, useSend } from "../ui/loaded";

/**
 * A graduate's or a patron's own details, edited in the app. (A student's
 * are on the Profile screen, which shows their record as well.)
 *
 * A graduate's details and work are one form with one Save, so the same
 * answer (what they do, where they live) is never asked twice.
 */

type AlumniDetails = {
  audience: "ALUMNI";
  email: string;
  profile: { fullName: string; phone: string; bio: string; directoryVisible: boolean };
  career: {
    profession: string;
    currentPosition: string;
    currentOrganization: string;
    industry: string;
    currentLocation: string;
    country: string;
    linkedinUrl: string;
    websiteUrl: string;
  };
};
type PatronDetails = {
  audience: "PATRON";
  email: string;
  profile: { title: string; fullName: string; phone: string; occupation: string; organization: string; jobTitle: string; address: string; region: string };
  titles: string[];
};
type Details = AlumniDetails | PatronDetails | { audience: "MEMBER"; email: string };

export function AccountDetails() {
  const state = useApi<Details>("/account");
  return <Loaded state={state} what="your details">{(data) => <DetailsForm data={data} />}</Loaded>;
}

function DetailsForm({ data }: { data: Details }) {
  const { refreshMe } = useAuth();
  const { busy, problem, errors, send } = useSend();
  const [form, setForm] = useState<Record<string, string>>({});
  const [listed, setListed] = useState(false);

  useEffect(() => {
    if (data.audience === "ALUMNI") {
      setForm({ ...data.profile, ...data.career } as unknown as Record<string, string>);
      setListed(data.profile.directoryVisible);
    } else if (data.audience === "PATRON") {
      setForm({ ...data.profile });
    }
  }, [data]);

  // A student's details are on the Profile screen, with their record.
  if (data.audience === "MEMBER") return <Redirect href="/profile" />;

  const field = (name: string, label: string, extra: Partial<React.ComponentProps<typeof TextField>> = {}) => (
    <TextField label={label} value={form[name] ?? ""} onChange={(v) => setForm((f) => ({ ...f, [name]: v }))} error={errors[name]} {...extra} />
  );

  const save = async () => {
    const body =
      data.audience === "ALUMNI" ? { action: "details", ...form, directoryVisible: listed } : { action: "profile", ...form };
    const reply = await send<{ message: string }>("/account", body);
    if (!reply) return;
    await refreshMe();
    saidDone("Your details are saved.");
  };

  return (
    <FormScreen>
      <Heading>My details</Heading>
      <Body muted>Signed in as {data.email}. To change your email address, contact the association.</Body>

      {data.audience === "PATRON" ? (
        <>
          <SelectField
            label="Title"
            value={form.title ?? ""}
            options={data.titles}
            onChange={(v) => setForm((f) => ({ ...f, title: v }))}
            error={errors.title}
          />
          {field("fullName", "Full name", { required: true, autoComplete: "name" })}
          {field("phone", "Phone", { required: true, keyboardType: "phone-pad", autoComplete: "tel" })}
          {field("occupation", "What work you do", { required: true })}
          {field("jobTitle", "Job title")}
          {field("organization", "Organisation")}
          {field("address", "Address", { multiline: true })}
          {field("region", "Region")}
        </>
      ) : (
        <>
          <SectionHeader title="About you" />
          {field("fullName", "Full name", { required: true, autoComplete: "name" })}
          {field("phone", "Phone or WhatsApp", { required: true, keyboardType: "phone-pad", autoComplete: "tel" })}
          {field("bio", "A few words about you", { multiline: true, maxLength: 1000, hint: "Shown to students looking for a mentor." })}
          <CheckField
            label="List me in the alumni directory"
            hint="Other members can see your name, programme, work and where you are."
            checked={listed}
            onChange={setListed}
          />

          <SectionHeader title="Your work" />
          {field("profession", "Profession")}
          {field("currentPosition", "Job title")}
          {field("currentOrganization", "Employer or organisation")}
          {field("industry", "Industry")}
          {field("currentLocation", "Town or city")}
          {field("country", "Country")}
          {field("linkedinUrl", "LinkedIn address", { keyboardType: "url", autoCapitalize: "none", hint: "Optional. It starts with https://" })}
          {field("websiteUrl", "Website", { keyboardType: "url", autoCapitalize: "none", hint: "Optional." })}
        </>
      )}

      <FormAlert message={problem} />
      <Button label="Save my details" busy={busy} onPress={() => void save()} />
    </FormScreen>
  );
}
