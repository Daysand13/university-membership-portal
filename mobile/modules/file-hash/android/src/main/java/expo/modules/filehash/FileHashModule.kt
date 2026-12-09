package expo.modules.filehash

import android.net.Uri
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileInputStream
import java.security.MessageDigest

/**
 * SHA-256 of a file on the phone, worked out by Android itself.
 *
 * The app checks every update it downloads against the fingerprint the
 * association published. Done in JavaScript that took a long while for a
 * 100 MB file, and the person sat at "100%" waiting. Here it is the
 * platform's own implementation, off the JavaScript thread, and takes a
 * moment.
 */
class FileHashModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("FileHash")

    // AsyncFunction bodies run off the JavaScript thread.
    AsyncFunction("sha256") { uri: String ->
      val path = if (uri.startsWith("file:")) Uri.parse(uri).path ?: uri else uri
      val digest = MessageDigest.getInstance("SHA-256")
      FileInputStream(File(path)).use { input ->
        val buffer = ByteArray(1 shl 20)
        while (true) {
          val read = input.read(buffer)
          if (read < 0) break
          digest.update(buffer, 0, read)
        }
      }
      digest.digest().joinToString("") { "%02x".format(it) }
    }
  }
}
