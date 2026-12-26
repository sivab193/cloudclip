package com.cloudclip.keyboard

import android.os.Handler
import android.os.Looper
import org.json.JSONArray
import java.util.UUID

// History exists only in memory while the user has the history panel open.
internal object KeyboardHistory {
  private val main = Handler(Looper.getMainLooper())
  private var requestId: String? = null
  private var observer: ((String, JSONArray) -> Unit)? = null

  fun open(onResult: (String, JSONArray) -> Unit) {
    observer = onResult
  }

  fun begin(): String = UUID.randomUUID().toString().also { requestId = it }

  fun isCurrent(id: String) = requestId == id && observer != null

  fun publish(id: String, status: String, json: String) {
    main.post {
      if (isCurrent(id)) {
        val entries = try { JSONArray(json) } catch (_: Exception) { JSONArray() }
        requestId = null
        observer?.invoke(status, entries)
      }
    }
  }

  fun invalidate() {
    main.post {
      requestId = null
      observer?.invoke("locked", JSONArray())
    }
  }

  fun close() {
    requestId = null
    observer = null
  }
}
