import { Alert, Platform } from "react-native";
import { Directory, File, Paths } from "expo-file-system";
import * as IntentLauncher from "expo-intent-launcher";
import { api } from "../api/client";

/**
 * Opening one of the person's files - a receipt, their CV, a letter, a
 * document from the library - in the phone's own PDF viewer.
 *
 * The server hands out a two-minute link to the file; the app downloads it
 * into its cache and asks Android to open it. Nothing goes through a
 * browser.
 */

export type FileKind = "dues-receipt" | "cv" | "letter" | "patron-document" | "library-document";

const FLAG_GRANT_READ_URI_PERMISSION = 1;

export async function openFile(kind: FileKind, id = "", name = "document"): Promise<void> {
  try {
    const link = await api.post<{ url: string; mimeType: string | null }>("/files/link", { kind, id });
    const folder = new Directory(Paths.cache, "files");
    if (!folder.exists) folder.create({ intermediates: true });
    const safe = name.replace(/[^A-Za-z0-9-]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "document";
    const extension = (link.mimeType ?? "application/pdf").includes("pdf") ? "pdf" : (link.mimeType ?? "").split("/")[1] || "bin";
    const target = new File(folder, `${safe}-${Date.now()}.${extension}`);
    const file = await File.downloadFileAsync(link.url, target);

    if (Platform.OS !== "android") return;
    try {
      await IntentLauncher.startActivityAsync("android.intent.action.VIEW", {
        data: file.contentUri,
        type: link.mimeType ?? "application/pdf",
        flags: FLAG_GRANT_READ_URI_PERMISSION,
      });
    } catch {
      // No app for that kind of file: offer to send it somewhere that can.
      await IntentLauncher.startActivityAsync("android.intent.action.SEND", {
        type: link.mimeType ?? "application/pdf",
        extra: { "android.intent.extra.STREAM": file.contentUri },
        flags: FLAG_GRANT_READ_URI_PERMISSION,
      });
    }
  } catch (err) {
    Alert.alert("Couldn't open it", err instanceof Error ? err.message : "Please check your connection and try again.");
  }
}
