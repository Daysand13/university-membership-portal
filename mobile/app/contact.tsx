import { useEffect, useState } from "react";
import { Linking } from "react-native";
import { useApi } from "../src/data/useApi";
import { openLink } from "../src/services/open";
import { useAuth } from "../src/auth/AuthContext";
import { Body, Button, Heading } from "../src/ui/components";
import { FormAlert, TextField } from "../src/ui/form";
import { ListGroup, ListRow, SectionHeader, type IconName } from "../src/ui/kit";
import { FormScreen, Loaded, saidDone, useSend } from "../src/ui/loaded";

/** Reaching the association: call, email, find the office, or write to it from here. */

type Contact = {
  phones: string[];
  emails: { label: string; address: string }[];
  physicalAddress: string | null;
  postalAddress: string | null;
  officeHours: string | null;
  socialLinks: { id: string; platform: string; name: string; url: string }[];
};

const SOCIAL_ICON: Record<string, IconName> = {
  FACEBOOK: "logo-facebook",
  TWITTER: "logo-twitter",
  X: "logo-twitter",
  INSTAGRAM: "logo-instagram",
  LINKEDIN: "logo-linkedin",
  YOUTUBE: "logo-youtube",
  TIKTOK: "logo-tiktok",
  WHATSAPP: "logo-whatsapp",
  TELEGRAM: "paper-plane",
};

export default function ContactScreen() {
  const state = useApi<Contact>("/pages/contact", { cacheKey: "page-contact" });
  const { identity, me } = useAuth();
  const { busy, problem, errors, send } = useSend();
  const [form, setForm] = useState({ name: "", email: "", phone: "", subject: "", message: "" });

  useEffect(() => {
    if (!identity) return;
    const email = me?.audience === "MEMBER" ? me.profile.email : me && "email" in me.profile ? String((me.profile as { email?: string }).email ?? "") : "";
    setForm((f) => ({ ...f, name: f.name || identity.name, email: f.email || email }));
  }, [identity, me]);

  const sendMessage = async () => {
    const reply = await send<{ message: string }>("/pages/contact", form);
    if (!reply) return;
    setForm((f) => ({ ...f, subject: "", message: "" }));
    saidDone(reply.message);
  };
  const set = (key: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [key]: v }));

  return (
    <Loaded state={state} what="contact details">
      {(data) => (
        <FormScreen>
          <Heading>Contact us</Heading>
          {data.officeHours ? <Body muted>Office hours: {data.officeHours}</Body> : null}

          <ListGroup>
            {data.phones.map((p) => (
              <ListRow key={p} icon="call" tone="green" title={p} subtitle="Call" onPress={() => void Linking.openURL(`tel:${p.replace(/\s+/g, "")}`)} />
            ))}
            {data.emails.map((e) => (
              <ListRow key={e.address} icon="mail" tone="blue" title={e.address} subtitle={e.label} onPress={() => void Linking.openURL(`mailto:${e.address}`)} />
            ))}
            {data.physicalAddress ? <ListRow icon="location" tone="rose" title={data.physicalAddress} subtitle="Where to find us" /> : null}
            {data.postalAddress ? <ListRow icon="mail-open" tone="purple" title={data.postalAddress} subtitle="Postal address" /> : null}
          </ListGroup>

          {data.socialLinks.length > 0 && (
            <>
              <SectionHeader title="Follow the association" />
              <ListGroup>
                {data.socialLinks.map((s) => (
                  <ListRow
                    key={s.id}
                    icon={SOCIAL_ICON[s.platform.toUpperCase()] ?? "globe"}
                    tone="teal"
                    title={s.name}
                    onPress={() => openLink(s.url)}
                    accessibilityHint={`Opens ${s.name}`}
                  />
                ))}
              </ListGroup>
            </>
          )}

          <SectionHeader title="Write to us" />
          <TextField label="Your name" value={form.name} onChange={set("name")} required error={errors.name} />
          <TextField label="Your email" value={form.email} onChange={set("email")} keyboardType="email-address" autoCapitalize="none" required error={errors.email} />
          <TextField label="Phone (optional)" value={form.phone} onChange={set("phone")} keyboardType="phone-pad" error={errors.phone} />
          <TextField label="Subject" value={form.subject} onChange={set("subject")} required error={errors.subject} />
          <TextField label="Your message" value={form.message} onChange={set("message")} multiline required error={errors.message} />
          <FormAlert message={problem} />
          <Button label="Send" busy={busy} disabled={!form.message.trim() || !form.subject.trim()} onPress={() => void sendMessage()} />
        </FormScreen>
      )}
    </Loaded>
  );
}
