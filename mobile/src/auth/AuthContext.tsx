import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import * as Device from "expo-device";
import * as Application from "expo-application";
import { Platform } from "react-native";
import { api, configureTokens, setAccessToken } from "../api/client";
import type { Identity, Me, SignedIn } from "../api/types";
import { clearSession, loadSession, saveSession, saveTokens } from "./storage";
import { forgetPushToken, refreshPushRegistration } from "../push/register";
import { clearCache } from "../data/useApi";
import { forgetSavedCard } from "../data/id-card-store";

/**
 * Who is signed in, for the whole app.
 *
 * The app starts signed out and looks for a saved session while the splash
 * is still up, so nobody sees a sign-in screen flash past before their own
 * dashboard appears.
 *
 * Signing out is deliberately thorough: the server is told, the tokens are
 * wiped, and the Firebase address goes with them — a phone that has been
 * handed on should stop receiving the association's notifications.
 */

type SignInResult =
  | { kind: "signed-in" }
  | { kind: "choose"; identities: Identity[] }
  | { kind: "failed"; message: string };

interface AuthValue {
  ready: boolean;
  identity: Identity | null;
  me: Me | null;
  signedIn: boolean;
  signIn: (identifier: string, password: string, audience?: Identity["audience"]) => Promise<SignInResult>;
  /** Starts a session the server has already opened — after a graduate signs up. */
  adoptSession: (session: SignedIn) => Promise<void>;
  signOut: () => Promise<void>;
  /**
   * Moves to another of the person's portals (Student Portal to Alumni
   * Portal, say) without a password. Throws with a message to show if the
   * server refuses.
   */
  switchPortal: (audience: Identity["audience"]) => Promise<void>;
  refreshMe: () => Promise<void>;
  /** Set when a session ended by itself, to be shown once on the sign-in screen. */
  endedMessage: string | null;
  clearEndedMessage: () => void;
}

const AuthContext = createContext<AuthValue | null>(null);

export function describeThisPhone() {
  return {
    deviceName: [Device.manufacturer, Device.modelName].filter(Boolean).join(" ") || "Android phone",
    appVersion: Application.nativeApplicationVersion ?? undefined,
    androidSdk: Platform.OS === "android" ? Number(Platform.Version) : undefined,
  };
}

/**
 * What this person left on the phone: cached lists and their ID card. Gone
 * with the session, so the next person to pick the phone up sees none of it.
 */
async function forgetSavedData(): Promise<void> {
  forgetSavedCard();
  await clearCache();
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [endedMessage, setEndedMessage] = useState<string | null>(null);

  const forget = useCallback(async (reason: string) => {
    setAccessToken(null, null);
    await clearSession();
    await forgetSavedData();
    setIdentity(null);
    setMe(null);
    setEndedMessage(reason);
  }, []);

  // Wired once, so the API client can save rotated tokens and hand back
  // control when a session is over.
  useEffect(() => {
    configureTokens({
      accessToken: null,
      refreshToken: null,
      onRefreshed: saveTokens,
      onSignedOut: forget,
    });
  }, [forget]);

  const loadMe = useCallback(async () => {
    try {
      setMe(await api.get<Me>("/me"));
    } catch {
      // Leave whatever was there. A failed /me is not a reason to throw
      // somebody out of a screen they are already looking at.
    }
  }, []);

  useEffect(() => {
    (async () => {
      const saved = await loadSession();
      if (saved) {
        setAccessToken(saved.accessToken, saved.refreshToken);
        setIdentity(saved.identity);
        await loadMe();
        // Firebase rotates addresses, so the one the server has may be
        // stale. This asks for nothing and prompts nobody; it only refreshes
        // an address for a phone that already agreed.
        void refreshPushRegistration();
      }
      setReady(true);
    })();
  }, [loadMe]);

  /**
   * Takes on a session. Tokens and /me first, identity last: setting the
   * identity is what moves the app from the sign-in screens to the
   * dashboard, and the dashboard should open with the person's details
   * already there rather than flash empty first.
   */
  const adoptSession = useCallback(
    async (session: SignedIn) => {
      setAccessToken(session.accessToken, session.refreshToken);
      await saveSession({
        accessToken: session.accessToken,
        refreshToken: session.refreshToken,
        identity: session.identity,
        deviceId: session.deviceId,
      });
      await loadMe();
      setEndedMessage(null);
      setIdentity(session.identity);
    },
    [loadMe],
  );

  const signIn = useCallback<AuthValue["signIn"]>(
    async (identifier, password, audience) => {
      try {
        const response = await api.post<SignedIn | { ok: true; chooseFrom: Identity[] }>(
          "/auth/login",
          { identifier, password, audience, device: describeThisPhone() },
          { open: true },
        );

        if ("chooseFrom" in response) return { kind: "choose", identities: response.chooseFrom };

        await adoptSession(response);
        return { kind: "signed-in" };
      } catch (err) {
        return { kind: "failed", message: (err as Error).message };
      }
    },
    [adoptSession],
  );

  const switchPortal = useCallback<AuthValue["switchPortal"]>(
    async (audience) => {
      const reply = await api.post<{ identity: Identity; accessToken: string; deviceId: string }>("/auth/switch", { audience });
      // The refresh token stays the one this phone already holds: the
      // server moved the phone's sign-in, so it now refreshes as the new portal.
      const saved = await loadSession();
      const refreshToken = saved?.refreshToken ?? null;
      setAccessToken(reply.accessToken, refreshToken);
      if (refreshToken) {
        await saveSession({ accessToken: reply.accessToken, refreshToken, identity: reply.identity, deviceId: reply.deviceId });
      }
      // One portal's saved card and lists are not the other's.
      await forgetSavedData();
      setMe(null);
      await loadMe();
      setIdentity(reply.identity);
    },
    [loadMe],
  );

  const signOut = useCallback(async () => {
    // Stop the notifications first: if the request to sign out fails, the
    // phone should still have gone quiet.
    await forgetPushToken().catch(() => {});
    await api.post("/auth/logout").catch(() => {});
    setAccessToken(null, null);
    await clearSession();
    await forgetSavedData();
    setIdentity(null);
    setMe(null);
    setEndedMessage(null);
  }, []);

  const value = useMemo<AuthValue>(
    () => ({
      ready,
      identity,
      me,
      signedIn: identity !== null,
      signIn,
      adoptSession,
      signOut,
      switchPortal,
      refreshMe: loadMe,
      endedMessage,
      clearEndedMessage: () => setEndedMessage(null),
    }),
    [ready, identity, me, signIn, adoptSession, signOut, switchPortal, loadMe, endedMessage],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth was called outside AuthProvider.");
  return value;
}
