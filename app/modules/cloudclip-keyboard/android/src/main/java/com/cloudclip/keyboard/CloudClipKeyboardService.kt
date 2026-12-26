package com.cloudclip.keyboard

import android.app.KeyguardManager
import android.content.Intent
import android.graphics.Color
import android.graphics.Rect
import android.graphics.drawable.GradientDrawable
import android.inputmethodservice.InputMethodService
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.text.InputType
import android.text.TextUtils
import android.view.KeyEvent
import android.view.View
import android.view.WindowInsets
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import com.facebook.react.ReactApplication
import com.facebook.react.ReactInstanceEventListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactContext
import com.facebook.react.jstasks.HeadlessJsTaskConfig
import com.facebook.react.jstasks.HeadlessJsTaskContext
import org.json.JSONArray

class CloudClipKeyboardService : InputMethodService() {
  private val main = Handler(Looper.getMainLooper())
  private lateinit var root: LinearLayout
  private var historyVisible = false
  private var shifted = false
  private var symbols = false
  private var moreSymbols = false
  private var sensitive = true
  private var historyRows: LinearLayout? = null
  private var status: TextView? = null
  private var startupListener: ReactInstanceEventListener? = null
  private val refresh = Runnable { if (historyVisible) requestHistory() }
  private val timeout = Runnable {
    if (historyVisible) {
      KeyboardHistory.close()
      KeyboardHistory.open { result, entries -> renderHistory(result, entries) }
      renderHistory("error", JSONArray())
    }
  }

  override fun onCreateInputView(): View {
    root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(dp(6), dp(4), dp(6), dp(8))
      setBackgroundColor(Color.rgb(16, 21, 27))
      setOnApplyWindowInsetsListener { view, insets ->
        view.post { updateNavigationPadding(view) }
        insets
      }
      addOnLayoutChangeListener { view, _, _, _, _, _, _, _, _ ->
        // A padding change during layout can clip a row in the IME window.
        view.post { updateNavigationPadding(view) }
      }
    }
    showKeys()
    return root
  }

  override fun onWindowShown() {
    super.onWindowShown()
    if (::root.isInitialized) root.requestApplyInsets()
  }

  @Suppress("DEPRECATION")
  private fun updateNavigationPadding(view: View) {
    if (!view.isAttachedToWindow) return
    val windowInsets = view.rootWindowInsets ?: return
    val decor = view.rootView
    if (view.width == 0 || view.height == 0 || decor.width == 0 || decor.height == 0) return

    // IME navigation controls can be drawn inside the decor, including as a
    // caption bar. Only reserve the portion that overlaps our input view.
    val bars = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      val insets = windowInsets.getInsets(
        WindowInsets.Type.navigationBars() or WindowInsets.Type.captionBar() or WindowInsets.Type.displayCutout()
      )
      Rect(insets.left, 0, insets.right, insets.bottom)
    } else {
      Rect(
        windowInsets.stableInsetLeft, 0, windowInsets.stableInsetRight, windowInsets.stableInsetBottom
      )
    }
    val position = IntArray(2).also(view::getLocationInWindow)
    val decorPosition = IntArray(2).also(decor::getLocationInWindow)
    val left = dp(6) + (decorPosition[0] + bars.left - position[0]).coerceAtLeast(0)
    val right = dp(6) + (position[0] + view.width - (decorPosition[0] + decor.width - bars.right)).coerceAtLeast(0)
    val bottom = dp(8) + (position[1] + view.height - (decorPosition[1] + decor.height - bars.bottom)).coerceAtLeast(0)
    if (view.paddingLeft != left || view.paddingRight != right || view.paddingBottom != bottom) {
      view.setPadding(left, dp(4), right, bottom)
      // The input window must expand instead of squeezing its fixed-height rows.
      decor.requestLayout()
    }
  }

  override fun onStartInputView(info: EditorInfo?, restarting: Boolean) {
    super.onStartInputView(info, restarting)
    val inputType = info?.inputType ?: 0
    val variation = inputType and InputType.TYPE_MASK_VARIATION
    val inputClass = inputType and InputType.TYPE_MASK_CLASS
    val keyguard = getSystemService(KEYGUARD_SERVICE) as KeyguardManager
    sensitive = keyguard.isDeviceLocked || inputType == InputType.TYPE_NULL ||
      (inputClass == InputType.TYPE_CLASS_TEXT && variation in setOf(
        InputType.TYPE_TEXT_VARIATION_PASSWORD, InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD,
        InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD
      )) || (inputClass == InputType.TYPE_CLASS_NUMBER && variation == InputType.TYPE_NUMBER_VARIATION_PASSWORD) ||
      ((info?.imeOptions ?: 0) and EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING) != 0
    closeHistory()
    shifted = false
    symbols = inputClass == InputType.TYPE_CLASS_NUMBER || inputClass == InputType.TYPE_CLASS_PHONE
    moreSymbols = false
    if (::root.isInitialized) showKeys()
  }

  override fun onFinishInputView(finishingInput: Boolean) {
    closeHistory()
    super.onFinishInputView(finishingInput)
  }

  override fun onWindowHidden() {
    closeHistory()
    if (::root.isInitialized) showKeys()
    super.onWindowHidden()
  }

  override fun onDestroy() {
    closeHistory()
    super.onDestroy()
  }

  private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()
  private fun keyBackground(color: Int) = GradientDrawable().apply {
    setColor(color)
    cornerRadius = dp(8).toFloat()
  }

  private fun button(label: String, action: () -> Unit): TextView = TextView(this).apply {
    text = label
    textSize = 16f
    gravity = android.view.Gravity.CENTER
    setTextColor(Color.rgb(237, 243, 249))
    background = keyBackground(Color.rgb(40, 52, 73))
    isClickable = true
    isFocusable = true
    contentDescription = when (label) {
      "⌫" -> "Backspace"
      "⇧" -> "Shift"
      "⇧ On" -> "Shift on"
      else -> label
    }
    setOnClickListener { action() }
  }

  private fun row(vararg keys: Pair<String, () -> Unit>) {
    val line = LinearLayout(this)
    keys.forEach { (label, action) ->
      val weight = if (label == "Space") 4f else 1f
      line.addView(button(label, action), LinearLayout.LayoutParams(0, dp(44), weight).apply {
        setMargins(dp(2), dp(2), dp(2), dp(2))
      })
    }
    root.addView(line)
  }

  private fun type(text: String) {
    currentInputConnection?.commitText(text, 1)
    if (shifted && !symbols) {
      shifted = false
      showKeys()
    }
  }

  private fun backspace() {
    val connection = currentInputConnection ?: return
    if (!connection.getSelectedText(0).isNullOrEmpty()) connection.commitText("", 1)
    else if (!connection.deleteSurroundingTextInCodePoints(1, 0)) connection.deleteSurroundingText(1, 0)
  }

  private fun enter() {
    val info = currentInputEditorInfo
    val action = (info?.imeOptions ?: 0) and EditorInfo.IME_MASK_ACTION
    val noEnterAction = ((info?.imeOptions ?: 0) and EditorInfo.IME_FLAG_NO_ENTER_ACTION) != 0
    if (!noEnterAction && action != EditorInfo.IME_ACTION_NONE && action != EditorInfo.IME_ACTION_UNSPECIFIED) {
      currentInputConnection?.performEditorAction(action)
    } else {
      currentInputConnection?.sendKeyEvent(KeyEvent(KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_ENTER))
      currentInputConnection?.sendKeyEvent(KeyEvent(KeyEvent.ACTION_UP, KeyEvent.KEYCODE_ENTER))
    }
  }

  private fun picker() {
    (getSystemService(INPUT_METHOD_SERVICE) as InputMethodManager).showInputMethodPicker()
  }

  private fun showKeys() {
    closeHistory()
    root.removeAllViews()
    val toolbar = if (sensitive) arrayOf("Switch keyboard" to { picker() })
      else arrayOf("CloudClip history" to { showHistory() }, "Switch keyboard" to { picker() })
    row(*toolbar)
    val lines = when {
      !symbols -> listOf("qwertyuiop", "asdfghjkl", "zxcvbnm")
      moreSymbols -> listOf("[]{}<>^~`", "_=\\|*€£¥", ".,:;!?")
      else -> listOf("1234567890", "@#\$%&-+()", "!?.,:;/'\"")
    }
    lines.forEachIndexed { index, letters ->
      val keys = letters.map { character ->
        val label = if (shifted && !symbols) character.uppercase() else character.toString()
        label to { type(label) }
      }.toMutableList()
      if (index == 2) {
        if (symbols) {
          keys.add(0, (if (moreSymbols) "1/2" else "2/2") to { moreSymbols = !moreSymbols; showKeys() })
        } else {
          keys.add(0, (if (shifted) "⇧ On" else "⇧") to { shifted = !shifted; showKeys() })
        }
        keys.add("⌫" to { backspace() })
      }
      row(*keys.toTypedArray())
    }
    row(
      (if (symbols) "ABC" else "?123") to { symbols = !symbols; moreSymbols = false; shifted = false; showKeys() },
      "," to { type(",") }, "Space" to { type(" ") }, "." to { type(".") }, "Enter" to { enter() }
    )
  }

  private fun showHistory() {
    if (sensitive) return
    historyVisible = true
    root.removeAllViews()
    row("ABC" to { showKeys() }, "Refresh" to { requestHistory() }, "Switch" to { picker() })
    status = TextView(this).apply {
      setTextColor(Color.rgb(180, 196, 214))
      textSize = 13f
      accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
      setPadding(dp(8), dp(8), dp(8), dp(8))
    }
    root.addView(status)
    val scroll = ScrollView(this)
    historyRows = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
    scroll.addView(historyRows)
    root.addView(scroll, LinearLayout.LayoutParams(-1, dp(200)))
    KeyboardHistory.open { result, entries -> renderHistory(result, entries) }
    requestHistory()
  }

  private fun renderHistory(result: String, entries: JSONArray) {
    if (!historyVisible) return
    detachStartupListener()
    main.removeCallbacks(timeout)
    main.removeCallbacks(refresh)
    val list = historyRows ?: return
    list.removeAllViews()
    status?.text = when (result) {
      "ready" -> if (entries.length() == 0) "No shared clips yet." else "Tap a clip to paste"
      "locked" -> "Open CloudClip to sign in or unlock your history."
      else -> "Could not load history. Check your connection and refresh."
    }
    if (result == "ready") {
      for (index in 0 until entries.length()) {
        val clip = entries.optJSONObject(index) ?: continue
        val content = clip.optString("content")
        val device = clip.optString("deviceName", "CloudClip")
        val preview = content.take(180) + if (content.length > 180) "…" else ""
        val item = button("$preview\n${device.take(60)}") {
          if (historyVisible && !sensitive && currentInputConnection?.commitText(content, 1) == true) showKeys()
        }.apply {
          gravity = android.view.Gravity.CENTER_VERTICAL
          maxLines = 3
          ellipsize = TextUtils.TruncateAt.END
          setPadding(dp(12), dp(7), dp(12), dp(7))
        }
        list.addView(item, LinearLayout.LayoutParams(-1, dp(64)).apply { setMargins(dp(2), dp(2), dp(2), dp(4)) })
      }
      main.postDelayed(refresh, 15000)
    }
    if (result == "locked") {
      list.addView(button("Open CloudClip") {
        packageManager.getLaunchIntentForPackage(packageName)?.let {
          startActivity(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }
      }, LinearLayout.LayoutParams(-1, dp(48)))
    }
  }

  private fun requestHistory() {
    if (!historyVisible || sensitive) return
    main.removeCallbacks(refresh)
    main.removeCallbacks(timeout)
    detachStartupListener()
    historyRows?.removeAllViews()
    status?.text = "Loading shared history…"
    val id = KeyboardHistory.begin()
    val host = (application as ReactApplication).reactHost
    if (host == null) {
      KeyboardHistory.publish(id, "error", "[]")
      return
    }
    fun start(context: ReactContext) {
      if (!KeyboardHistory.isCurrent(id)) return
      val data = Arguments.createMap().apply { putString("requestId", id) }
      try {
        HeadlessJsTaskContext.getInstance(context).startTask(
          HeadlessJsTaskConfig("CloudClipKeyboardHistory", data, 45000, true)
        )
      } catch (_: RuntimeException) {
        KeyboardHistory.publish(id, "error", "[]")
      }
    }
    main.postDelayed(timeout, 45000)
    val context = host.currentReactContext
    if (context != null) {
      start(context)
    } else {
      val listener = object : ReactInstanceEventListener {
        override fun onReactContextInitialized(context: ReactContext) {
          main.post {
            if (KeyboardHistory.isCurrent(id)) {
              detachStartupListener()
              start(context)
            }
          }
        }
      }
      startupListener = listener
      host.addReactInstanceEventListener(listener)
      try {
        host.start()
      } catch (_: RuntimeException) {
        KeyboardHistory.publish(id, "error", "[]")
      }
    }
  }

  private fun detachStartupListener() {
    startupListener?.let { (application as ReactApplication).reactHost?.removeReactInstanceEventListener(it) }
    startupListener = null
  }

  private fun closeHistory() {
    historyVisible = false
    main.removeCallbacks(refresh)
    main.removeCallbacks(timeout)
    detachStartupListener()
    KeyboardHistory.close()
    historyRows?.removeAllViews()
    historyRows = null
    status = null
  }
}
