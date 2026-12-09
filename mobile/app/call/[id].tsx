import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, PermissionsAndroid, Platform, View } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useKeepAwake } from "expo-keep-awake";
import { api } from "../../src/api/client";
import { useApi } from "../../src/data/useApi";
import { makeStyles, useTheme } from "../../src/a11y/preferences";
import { ReadableScreen } from "../../src/a11y/reading";
import { Body, Button, Card, Heading, Screen } from "../../src/ui/components";
import { FormAlert } from "../../src/ui/form";
import { Avatar } from "../../src/ui/kit";
import { Loaded } from "../../src/ui/loaded";
import { Text } from "../../src/ui/Text";
import { spacing } from "../../src/theme";

/**
 * A mentorship call, in the app.
 *
 * The meeting itself is the association's video service (Jitsi), drawn in
 * a frame on this screen, configured as on the website: nothing recorded,
 * streamed or transcribed, the name fixed, no invitations. The app tells
 * the association when the call starts, checks in while it goes on so the
 * other side can see you're there, and says when you leave. Everything
 * that happens - somebody joining, leaving, the microphone going off - is
 * also said aloud for somebody using TalkBack.
 */

type CallSetup = {
  side: "student" | "mentor";
  displayName: string;
  otherName: string;
  otherPhotoUrl: string | null;
  otherIsWaiting: boolean;
  meeting: { domain: string; scriptUrl: string; roomName: string; jwt: string | null };
};

const HEARTBEAT_MS = 45_000;

const useStyles = makeStyles((t) => ({
  person: { alignItems: "center", gap: spacing.sm, paddingVertical: spacing.lg },
  name: { fontSize: t.type.title, fontWeight: "800", color: t.colours.heading, textAlign: "center" },
  muted: { fontSize: t.type.small, color: t.colours.muted, lineHeight: t.type.small * 1.5, textAlign: "center" },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: t.colours.surface,
    borderTopWidth: t.border,
    borderTopColor: t.colours.line,
  },
  status: { flex: 1, fontSize: t.type.small, color: t.colours.ink },
}));

function meetingPage(setup: CallSetup, withVideo: boolean): string {
  const options = {
    roomName: setup.meeting.roomName,
    jwt: setup.meeting.jwt ?? undefined,
    userInfo: { displayName: setup.displayName },
    configOverwrite: {
      startWithAudioMuted: false,
      startWithVideoMuted: !withVideo,
      prejoinConfig: { enabled: false },
      prejoinPageEnabled: false,
      disableDeepLinking: true,
      disableInviteFunctions: true,
      readOnlyName: true,
      fileRecordingsEnabled: false,
      liveStreamingEnabled: false,
      localRecording: { disable: true },
      recordingService: { enabled: false },
      transcription: { enabled: false },
      disableThirdPartyRequests: true,
      lobby: { autoKnock: true },
      subject: "Mentorship call",
      toolbarButtons: ["microphone", "camera", "chat", "raisehand", "tileview", "noisesuppression", "toggle-camera", "hangup"],
    },
    interfaceConfigOverwrite: { MOBILE_APP_PROMO: false },
  };
  // Safe inside a <script>: no "<" survives to close it early.
  const json = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c");
  return `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width, initial-scale=1">
<style>html,body,#meet{margin:0;height:100%;width:100%;background:#14153D;overflow:hidden}</style></head>
<body><div id="meet"></div>
<script src=${json(setup.meeting.scriptUrl)}></script>
<script>
(function () {
  var send = function (type, data) { window.ReactNativeWebView.postMessage(JSON.stringify({ type: type, data: data || {} })); };
  if (!window.JitsiMeetExternalAPI) { send("failed"); return; }
  var options = ${json(options)};
  options.parentNode = document.getElementById("meet");
  options.width = "100%"; options.height = "100%";
  var api = new JitsiMeetExternalAPI(${json(setup.meeting.domain)}, options);
  var names = {};
  api.addEventListener("videoConferenceJoined", function () { send("joined"); });
  api.addEventListener("participantJoined", function (p) { names[p.id] = p.displayName || "Somebody"; send("participantJoined", { name: names[p.id] }); });
  api.addEventListener("participantLeft", function (p) { send("participantLeft", { name: names[p.id] || "Somebody" }); delete names[p.id]; });
  api.addEventListener("audioMuteStatusChanged", function (p) { send("mic", { on: !p.muted }); });
  api.addEventListener("videoMuteStatusChanged", function (p) { send("camera", { on: !p.muted }); });
  api.addEventListener("videoConferenceLeft", function () { send("ended"); });
  api.addEventListener("readyToClose", function () { send("ended"); });
  window.hangUp = function () { try { api.executeCommand("hangup"); } catch (e) {} setTimeout(function () { send("ended"); }, 800); };
})();
</script></body></html>`;
}

async function allowMicrophone(withVideo: boolean): Promise<boolean> {
  if (Platform.OS !== "android") return true;
  const wanted = [PermissionsAndroid.PERMISSIONS.RECORD_AUDIO, ...(withVideo ? [PermissionsAndroid.PERMISSIONS.CAMERA] : [])];
  const result = await PermissionsAndroid.requestMultiple(wanted);
  return result[PermissionsAndroid.PERMISSIONS.RECORD_AUDIO] === PermissionsAndroid.RESULTS.GRANTED;
}

export default function CallScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const state = useApi<CallSetup>(`/mentorship/${id}/call`);
  return <Loaded state={state} what="the call">{(setup) => <Call id={id} setup={setup} />}</Loaded>;
}

function Call({ id, setup }: { id: string; setup: CallSetup }) {
  const styles = useStyles();
  const theme = useTheme();
  const [withVideo, setWithVideo] = useState<boolean | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [status, setStatus] = useState("Connecting…");
  const [starting, setStarting] = useState(false);
  const callId = useRef<string | null>(null);
  const view = useRef<WebView>(null);
  const finished = useRef(false);
  const firstName = setup.otherName.split(" ")[0];

  const say = useCallback((words: string) => {
    setStatus(words);
    AccessibilityInfo.announceForAccessibility(words);
  }, []);

  const join = useCallback(
    async (video: boolean) => {
      const reply = await api.post<{ callId: string }>(`/mentorship/${id}/call`, { action: "join", withVideo: video });
      callId.current = reply.callId;
    },
    [id],
  );

  const leave = useCallback(() => {
    const current = callId.current;
    callId.current = null;
    if (current) void api.post(`/mentorship/${id}/call`, { action: "leave", callId: current }).catch(() => undefined);
  }, [id]);

  // Leaving the screen any way at all leaves the call.
  useEffect(() => leave, [leave]);

  useEffect(() => {
    if (withVideo === null) return;
    const timer = setInterval(async () => {
      if (!callId.current) return;
      try {
        const { live } = await api.post<{ live: boolean }>(`/mentorship/${id}/call`, { action: "checkin", callId: callId.current });
        if (!live) await join(withVideo);
      } catch {
        // A dropped check-in is caught by the next one.
      }
    }, HEARTBEAT_MS);
    return () => clearInterval(timer);
  }, [id, join, withVideo]);

  const start = async (video: boolean) => {
    setProblem(null);
    setStarting(true);
    try {
      if (!(await allowMicrophone(video))) {
        setProblem("The call needs your microphone. Allow it for ASSN in your phone's settings, then try again.");
        return;
      }
      await join(video);
      setWithVideo(video);
    } catch (err) {
      setProblem(err instanceof Error ? err.message : "The call couldn't start. Please try again.");
    } finally {
      setStarting(false);
    }
  };

  /** Once, however the call ends: the hang-up button, the meeting's own, or ours. */
  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    leave();
    if (router.canGoBack()) router.back();
  };

  const html = useMemo(() => (withVideo === null ? "" : meetingPage(setup, withVideo)), [setup, withVideo]);

  const onMessage = (event: WebViewMessageEvent) => {
    let message: { type: string; data: { name?: string; on?: boolean } };
    try {
      message = JSON.parse(event.nativeEvent.data);
    } catch {
      return;
    }
    const { type, data } = message;
    if (type === "failed") setProblem("The call service couldn't be reached. Check your connection and try again.");
    if (type === "joined") say(setup.otherIsWaiting ? `You're in the call with ${firstName}.` : `You're in the call. ${firstName} has been told and can join you.`);
    if (type === "participantJoined") say(`${data.name ?? firstName} joined the call.`);
    if (type === "participantLeft") say(`${data.name ?? firstName} left the call.`);
    if (type === "mic") say(data.on ? "Your microphone is on." : "Your microphone is off.");
    if (type === "camera") say(data.on ? "Your camera is on." : "Your camera is off.");
    if (type === "ended") finish();
  };

  if (withVideo === null) {
    return (
      <Screen scroll>
        <Stack.Screen options={{ title: `Call ${firstName}` }} />
        <View style={styles.person}>
          <Avatar name={setup.otherName} photoUrl={setup.otherPhotoUrl} size={112} />
          <Heading>{setup.otherName}</Heading>
          <Text accessibilityLiveRegion="polite" style={styles.muted}>
            {setup.otherIsWaiting ? `${firstName} is in the call now, waiting for you.` : `${firstName} is told you're calling and can join you.`}
          </Text>
        </View>
        <Card>
          <Body muted>Nothing is recorded. You can turn your camera on or off during the call.</Body>
          <FormAlert message={problem} />
          <Button label="Voice call" busy={starting} onPress={() => void start(false)} accessibilityHint="Starts the call with your microphone only" />
          <Button label="Video call" variant="outline" disabled={starting} onPress={() => void start(true)} accessibilityHint="Starts the call with your camera on" />
        </Card>
      </Screen>
    );
  }

  return (
    <ReadableScreen>
      <Stack.Screen options={{ title: `Call with ${firstName}`, headerBackVisible: false }} />
      <KeepAwake />
      <View style={{ flex: 1, backgroundColor: theme.colours.headerFrom }}>
        {problem ? (
          <View style={{ padding: spacing.lg }}>
            <FormAlert message={problem} />
          </View>
        ) : null}
        <WebView
          ref={view}
          source={{ html, baseUrl: `https://${setup.meeting.domain}` }}
          originWhitelist={["https://*"]}
          onMessage={onMessage}
          mediaCapturePermissionGrantType="grant"
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          setSupportMultipleWindows={false}
          allowFileAccess={false}
          style={{ flex: 1, backgroundColor: theme.colours.headerFrom }}
        />
        <View style={styles.bar}>
          <Text accessibilityLiveRegion="polite" style={styles.status}>
            {status}
          </Text>
          <Button
            label="Leave the call"
            variant="danger"
            onPress={() => {
              view.current?.injectJavaScript("window.hangUp && window.hangUp(); true;");
              setTimeout(finish, 1500);
            }}
          />
        </View>
      </View>
    </ReadableScreen>
  );
}

function KeepAwake() {
  useKeepAwake();
  return null;
}
