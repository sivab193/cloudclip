package com.cloudclip.keyboard

import android.content.Context
import android.content.Intent
import android.provider.Settings
import android.view.inputmethod.InputMethodManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class KeyboardModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("CloudClipKeyboard")

    AsyncFunction("sharedItems") {
      ShareInbox.list(requireNotNull(appContext.reactContext))
    }
    AsyncFunction("removeSharedItem") { id: String ->
      ShareInbox.remove(requireNotNull(appContext.reactContext), id)
    }

    Function("openSettings") {
      val context = requireNotNull(appContext.reactContext)
      context.startActivity(Intent(Settings.ACTION_INPUT_METHOD_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    Function("showPicker") {
      val context = requireNotNull(appContext.reactContext)
      val manager = context.getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager
      manager.showInputMethodPicker()
    }

    Function("isEnabled") {
      val context = requireNotNull(appContext.reactContext)
      val manager = context.getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager
      manager.enabledInputMethodList.any { it.packageName == context.packageName && it.serviceName.endsWith(".CloudClipKeyboardService") }
    }

    Function("publish") { requestId: String, status: String, entriesJson: String ->
      KeyboardHistory.publish(requestId, status, entriesJson)
    }

    Function("invalidate") {
      KeyboardHistory.invalidate()
    }
  }
}
