import { requireOptionalNativeModule } from "expo";

type FileHashModule = { sha256(uri: string): Promise<string> };

// Optional: a build without it (the test runner, an old development
// client) falls back to hashing in JavaScript.
const native = requireOptionalNativeModule<FileHashModule>("FileHash");

/** The file's SHA-256 in lower-case hex, or null where the native module isn't in this build. */
export async function nativeSha256(uri: string): Promise<string | null> {
  if (!native) return null;
  return native.sha256(uri);
}
