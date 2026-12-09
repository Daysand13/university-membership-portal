import { useCallback, useState, type ReactNode } from "react";
import { Alert, KeyboardAvoidingView, Platform } from "react-native";
import { api, ApiError } from "../api/client";
import { Loading, Problem, Screen } from "./components";

/**
 * Small pieces every one of the app's own screens repeats: waiting for the
 * screen's data, and sending a form and showing what came back wrong next
 * to the field it belongs to.
 */

type LoadedState<T> = { data: T | null; error: string | null; loading: boolean; refresh: () => Promise<void> | void };

/** The loading and the problem states, so a screen only draws the data. */
export function Loaded<T>({
  state,
  what,
  children,
}: {
  state: LoadedState<T>;
  what: string;
  children: (data: T) => ReactNode;
}) {
  if (state.loading && !state.data) {
    return (
      <Screen>
        <Loading what={what} />
      </Screen>
    );
  }
  if (!state.data) {
    return (
      <Screen>
        <Problem message={state.error ?? `We couldn't load ${what}.`} onRetry={() => void state.refresh()} />
      </Screen>
    );
  }
  return <>{children(state.data)}</>;
}

/** A form screen: scrolls, and keeps the field being typed in above the keyboard. */
export function FormScreen({ children }: { children: ReactNode }) {
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen scroll>{children}</Screen>
    </KeyboardAvoidingView>
  );
}

/**
 * Sending something. `send` posts and resolves to whatever the server
 * answered; field errors land in `errors`, anything else in `problem`.
 */
export function useSend() {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string[]>>({});

  const send = useCallback(async <R,>(path: string, body: unknown): Promise<R | null> => {
    setBusy(true);
    setProblem(null);
    setErrors({});
    try {
      return await api.post<R>(path, body);
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) {
        setErrors(err.fieldErrors);
        setProblem(err.message || "Please check the answers marked below.");
      } else {
        setProblem(err instanceof Error ? err.message : "That didn't go through. Please try again.");
      }
      return null;
    } finally {
      setBusy(false);
    }
  }, []);

  return { busy, problem, errors, send, setProblem, setErrors };
}

/** Asks before something that can't be undone. */
export function confirmFirst(title: string, message: string, action: string, run: () => void, destructive = true) {
  Alert.alert(title, message, [
    { text: "Cancel", style: "cancel" },
    { text: action, style: destructive ? "destructive" : "default", onPress: run },
  ]);
}

/** A short "done" message, for actions that don't leave the screen. */
export function saidDone(message: string) {
  Alert.alert("Done", message);
}
