import { File } from "expo-file-system";
import { nativeSha256 } from "../../modules/file-hash";
import { Sha256 } from "./sha256";

/**
 * Hashing a file on disk.
 *
 * Kept apart from the algorithm itself, which has no business knowing what
 * a file is — and which could not be tested at all while it imported one,
 * since pulling in expo-file-system drags the whole of React Native along.
 *
 * Read as a stream rather than into memory: an APK is tens of megabytes
 * and a phone with 2GB of RAM should not hold it all at once to check it.
 */
export async function createHash(uri: string): Promise<string> {
  // Android's own SHA-256 first: a second or so, where this JavaScript one
  // kept people waiting at 100% for a long while on a 100 MB download.
  try {
    const fast = await nativeSha256(uri);
    if (fast) return fast;
  } catch {
    // Fall through to the slow, sure way.
  }

  const file = new File(uri);
  const hash = new Sha256();

  const reader = file.readableStream().getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) hash.update(value);
    }
  } finally {
    reader.releaseLock();
  }

  return hash.digestHex();
}
