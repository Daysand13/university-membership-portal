import { useState } from "react";
import { router } from "expo-router";
import { Body, Button, Heading } from "../../src/ui/components";
import { FormAlert, TextField } from "../../src/ui/form";
import { FormScreen, saidDone, useSend } from "../../src/ui/loaded";
import { useAuth } from "../../src/auth/AuthContext";

/** Setting a new password, for whichever portal the person is signed in to. */
export default function PasswordScreen() {
  const { refreshMe } = useAuth();
  const { busy, problem, errors, send } = useSend();
  const [currentPassword, setCurrent] = useState("");
  const [newPassword, setNew] = useState("");
  const [confirmNewPassword, setConfirm] = useState("");

  const save = async () => {
    const reply = await send<{ message: string }>("/account", { action: "password", currentPassword, newPassword, confirmNewPassword });
    if (!reply) return;
    await refreshMe();
    saidDone(reply.message);
    router.back();
  };

  return (
    <FormScreen>
      <Heading>Change your password</Heading>
      <Body muted>Use at least 8 characters. You stay signed in on this phone.</Body>
      <TextField label="Current password" value={currentPassword} onChange={setCurrent} secret autoComplete="current-password" required error={errors.currentPassword} />
      <TextField label="New password" value={newPassword} onChange={setNew} secret autoComplete="new-password" required error={errors.newPassword} />
      <TextField label="Type the new password again" value={confirmNewPassword} onChange={setConfirm} secret autoComplete="new-password" required error={errors.confirmNewPassword} />
      <FormAlert message={problem} />
      <Button label="Change password" busy={busy} disabled={!currentPassword || !newPassword || !confirmNewPassword} onPress={() => void save()} />
    </FormScreen>
  );
}
