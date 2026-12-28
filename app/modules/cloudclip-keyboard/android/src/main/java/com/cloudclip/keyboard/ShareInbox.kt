package com.cloudclip.keyboard

import android.content.Context
import org.json.JSONObject
import java.io.File

internal object ShareInbox {
  fun directory(context: Context) = File(context.filesDir, "share-inbox").apply { mkdirs() }
  @Synchronized fun list(context: Context): String {
    val result = org.json.JSONArray()
    directory(context).listFiles()?.filter { it.extension == "json" }?.sortedBy { it.lastModified() }?.forEach {
      try { result.put(JSONObject(it.readText())) } catch (_: Exception) { }
    }
    return result.toString()
  }
  @Synchronized fun remove(context: Context, id: String) {
    require(Regex("[a-f0-9-]{36}").matches(id))
    File(directory(context), "$id.bin").delete()
    File(directory(context), "$id.json").delete()
  }
}
