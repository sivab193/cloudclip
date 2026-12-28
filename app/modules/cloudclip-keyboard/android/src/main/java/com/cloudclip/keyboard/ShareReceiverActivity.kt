package com.cloudclip.keyboard

import android.app.Activity
import android.os.Bundle
import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import android.widget.Toast
import org.json.JSONObject
import java.io.File
import java.util.UUID

class ShareReceiverActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    if (savedInstanceState != null) { finish(); return }
    val incoming = intent
    Thread {
      var failure: String? = null
      try {
        require(incoming.action == Intent.ACTION_SEND || incoming.action == Intent.ACTION_SEND_MULTIPLE)
        @Suppress("DEPRECATION")
        val streams = if (incoming.action == Intent.ACTION_SEND_MULTIPLE) incoming.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM).orEmpty()
          else listOfNotNull(incoming.getParcelableExtra<Uri>(Intent.EXTRA_STREAM))
        val directory = ShareInbox.directory(this)
        require(streams.size <= 20) { "Share up to 20 files at a time" }
        require((directory.listFiles()?.count { it.extension == "json" } ?: 0) + maxOf(streams.size, 1) <= 100) { "Share inbox is full" }
        if (streams.isEmpty()) {
          val text = incoming.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString().orEmpty()
          require(text.isNotBlank() && text.toByteArray().size <= 140000) { "Text is empty or too large" }
          val id = UUID.randomUUID().toString()
          File(directory, "$id.json").writeText(JSONObject().put("id", id).put("text", text).toString())
        }
        streams.forEach { uri ->
          require(uri.scheme == "content") { "Unsupported shared file" }
          val id = UUID.randomUUID().toString()
          var name = "shared-file"
          contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
            if (cursor.moveToFirst()) name = cursor.getString(0) ?: name
          }
          name = name.replace(Regex("[\\\\/\\x00-\\x1f<>:\"|?*]"), "_").take(255)
          if (name.isBlank() || name.all { it == '.' }) name = "shared-file"
          val file = File(directory, "$id.bin")
          try {
            require(directory.listFiles().orEmpty().sumOf { it.length() } < 200L * 1024 * 1024) { "Share inbox is full" }
            requireNotNull(contentResolver.openInputStream(uri)).use { input ->
              file.outputStream().use { output ->
                val buffer = ByteArray(65536); var total = 0
                while (true) {
                  val count = input.read(buffer)
                  if (count < 0) break
                  total += count
                  require(total <= 10 * 1024 * 1024) { "Files must be 10 MB or smaller" }
                  output.write(buffer, 0, count)
                }
              }
            }
            File(directory, "$id.json").writeText(JSONObject().put("id", id).put("uri", Uri.fromFile(file).toString()).put("name", name).put("size", file.length()).toString())
          } catch (e: Exception) { file.delete(); throw e }
        }
      } catch (e: Exception) { failure = e.message ?: "Could not import shared content" }
      runOnUiThread {
        failure?.let { Toast.makeText(this, it, Toast.LENGTH_LONG).show() }
        packageManager.getLaunchIntentForPackage(packageName)?.let { launch ->
          launch.action = Intent.ACTION_VIEW
          launch.data = Uri.parse("cloudclip:///")
          launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
          startActivity(launch)
        }
        finish()
      }
    }.start()
  }
}
