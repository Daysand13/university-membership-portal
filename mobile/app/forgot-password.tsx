import { useState } from "react";
import { KeyboardAvoidingView, Platform } from "react-native";
import { router } from "expo-router";
import { api, ApiError } from "../src/api/client";
import { useAuth } from "../src/auth/AuthContext";
import { registerForPush } from "../src/push/register";
import type { Identity } from "../src/api/types";
import { Body, Button, Card, Heading, Screen } from "../src/ui/components";
import { FormAlert, TextField } from "../src/ui/form";
import { Text } from "../src/ui/Text";
import { makeStyles } from "../src/a11y/preferences";

/**
 * Getting back into an account, all in the app.
 *
 * The person gives their email address and we email them a six-digit
 * code. They type the code here with a new password, which is set on every
 * account they have on that address, and they're signed straight in. The
 * first answer is the same whether or not the address has an account.
 */

const useStyles = makeStyles((t) => ({
  sent: { fontSize: t.type.body, color: t.colours.ink, lineHeight: t.type.body * 1.5 },
  choiceTitle: { fontSize: t.type.subheading, fontWeight: "700", color: t.colours.heading },
  muted: { fontSize: t.type.small, color: t.colours.muted, lineHeight: t.type.small * 1.5 },
}));

type Errors = Record<string, string[] | undefined>;

export default function ForgotPasswordScreen() {
  const styles = useStyles();
  const { signIn } = useAuth();
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [sentMessage, setSentMessage] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [choices, setChoices] = useState<Identity[] | null>(null);

  const fail = (err: unknown) => {
    if (err instanceof ApiError && Object.keys(err.fieldErrors).length > 0) {
      setErrors(err.fieldErrors);
      setProblem(err.fieldErrors.code ? null : err.message);
    } else {
      setProblem(err instanceof Error ? err.message : "That didn't go through. Please try again.");
    }
  };

  const sendCode = async () => {
    setBusy(true);
    setProblem(null);
    setErrors({});
    try {
      const reply = await api.post<{ message: string }>("/auth/forgot", { email, via: "code" }, { open: true });
      setSentMessage(reply.message);
      setStep("code");
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const openPortal = async (audience?: Identity["audience"]) => {
    const result = await signIn(email.trim(), password, audience);
    if (result.kind === "choose") {
      setChoices(result.identities);
    } else if (result.kind === "failed") {
      // The password is set either way; sign-in can be done by hand.
      router.replace("/sign-in");
    } else {
      void registerForPush();
    }
  };

  const reset = async () => {
    setBusy(true);
    setProblem(null);
    setErrors({});
    try {
      await api.post<{ message: string }>("/auth/reset", { email, code, newPassword: password, confirmNewPassword: confirm }, { open: true });
      await openPortal();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  if (choices) {
    return (
      <Screen scroll>
        <Heading>Your new password is set</Heading>
        <Body muted>You belong to more than one portal. Choose the one to open.</Body>
        {choices.map((choice) => (
          <Card key={choice.audience} onPress={() => void openPortal(choice.audience)} accessibilityLabel={`Open the ${choice.label} as ${choice.name}`}>
            <Text style={styles.choiceTitle}>{choice.label}</Text>
            <Text style={styles.muted}>{choice.name}</Text>
          </Card>
        ))}
      </Screen>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen scroll>
        <Heading>Forgotten your password?</Heading>
        {step === "email" ? (
          <>
            <Body muted>Enter the email address on your account. We&apos;ll email you a 6-digit code to set a new password here in the app.</Body>
            <TextField
              label="Email address"
              value={email}
              onChange={setEmail}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              inputMode="email"
              required
              error={errors.email}
            />
            <FormAlert message={problem} />
            <Button label="Email me a code" busy={busy} disabled={email.trim().length === 0} onPress={() => void sendCode()} />
          </>
        ) : (
          <>
            <Text accessibilityRole="alert" style={styles.sent}>
              {sentMessage}
            </Text>
            <TextField
              label="Code from the email"
              value={code}
              onChange={(value) => setCode(value.replace(/\D/g, "").slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              maxLength={7}
              required
              error={errors.code}
              hint={`Sent to ${email.trim()}. It works for 30 minutes.`}
            />
            <TextField label="New password" value={password} onChange={setPassword} secret autoComplete="new-password" required error={errors.newPassword} />
            <TextField label="Type it again" value={confirm} onChange={setConfirm} secret autoComplete="new-password" required error={errors.confirmNewPassword} />
            <FormAlert message={problem} />
            <Button
              label="Set my new password"
              busy={busy}
              disabled={code.length !== 6 || password.length === 0 || confirm.length === 0}
              onPress={() => void reset()}
            />
            <Button label="Send another code" variant="outline" disabled={busy} onPress={() => void sendCode()} />
            <Button
              label="Use a different email address"
              variant="outline"
              disabled={busy}
              onPress={() => {
                setStep("email");
                setCode("");
                setErrors({});
                setProblem(null);
              }}
            />
          </>
        )}
      </Screen>
    </KeyboardAvoidingView>
  );
}
