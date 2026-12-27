package com.cloudclip.keyboard

import android.app.KeyguardManager
import android.content.Intent
import android.content.res.ColorStateList
import android.content.res.Configuration
import android.graphics.Rect
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.inputmethodservice.InputMethodService
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.text.InputType
import android.text.TextUtils
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.View
import android.view.WindowInsets
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.widget.FrameLayout
import android.widget.HorizontalScrollView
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
  private enum class Page { LETTERS, SYMBOLS, MORE_SYMBOLS, EMOJI, NUMBER, PHONE }
  private enum class Shift { OFF, ON, LOCKED }
  private enum class HistoryMode { CLOSED, SUGGESTIONS, STRIP, GRID }
  private enum class KeyStyle { LETTER, NUMBER, ACTION, TOOLBAR, SUGGESTION, ACCENT }

  private data class Key(
    val label: String,
    val weight: Float = 1f,
    val style: KeyStyle = KeyStyle.LETTER,
    val description: String = label,
    val longPress: (() -> Unit)? = null,
    val repeat: Boolean = false,
    val hint: String? = null,
    val action: () -> Unit,
  )

  private data class Clip(val content: String, val deviceName: String)

  private val main = Handler(Looper.getMainLooper())
  private lateinit var root: LinearLayout
  private lateinit var palette: KeyboardPalette
  private var keyboardRows: LinearLayout? = null
  private var historyPanel: LinearLayout? = null
  private var historyScroll: View? = null
  private var page = Page.LETTERS
  private var shift = Shift.OFF
  private var lastShiftTap = 0L
  private var sensitive = true
  private var automaticSuggestionsAllowed = false
  private val preferences by lazy { getSharedPreferences("cloudclip.keyboard", MODE_PRIVATE) }
  private val suggestionsEnabled get() = preferences.getBoolean("clipboardSuggestions", true)
  private var historyMode = HistoryMode.CLOSED
  private var clips: List<Clip> = emptyList()
  private var historyStatus = "loading"
  private var historyLoading = false
  private var startupListener: ReactInstanceEventListener? = null
  private var repeatingKey: View? = null
  private var visibleSuggestions: List<Clip> = emptyList()
  private var selectionStart = -1
  private var selectionEnd = -1

  private val updateSuggestions = Runnable {
    // Word completions change on every keystroke, so always refresh (debounced to 80ms).
    if (historyMode == HistoryMode.SUGGESTIONS && !sensitive) renderHistoryPanel()
  }

  private val repeatBackspace = object : Runnable {
    override fun run() {
      val key = repeatingKey
      if (key == null || !key.isAttachedToWindow || !key.isPressed) {
        stopRepeating()
        return
      }
      backspace()
      main.postDelayed(this, 65)
    }
  }

  private val refresh = Runnable {
    if (historyMode != HistoryMode.CLOSED) requestHistory()
  }

  private val timeout = Runnable {
    if (historyMode != HistoryMode.CLOSED) {
      KeyboardHistory.close()
      KeyboardHistory.open(::receiveHistory)
      receiveHistory("error", JSONArray())
    }
  }

  override fun onCreateInputView(): View {
    palette = KeyboardPalette.from(resources.configuration)
    root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(dp(6), dp(4), dp(6), dp(8))
      setBackgroundColor(palette.background)
      setOnApplyWindowInsetsListener { view, insets ->
        view.post { updateNavigationPadding(view) }
        insets
      }
      addOnLayoutChangeListener { view, _, _, _, _, _, _, _, _ ->
        // A padding change during layout can clip a row in the IME window.
        view.post { updateNavigationPadding(view) }
      }
    }
    renderKeyboard()
    return root
  }

  override fun onWindowShown() {
    super.onWindowShown()
    if (::root.isInitialized) root.requestApplyInsets()
    if (automaticSuggestionsAllowed && suggestionsEnabled && historyMode == HistoryMode.CLOSED) {
      openHistory(HistoryMode.SUGGESTIONS)
    }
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
    automaticSuggestionsAllowed = !sensitive && inputClass == InputType.TYPE_CLASS_TEXT &&
      (inputType and InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS) == 0
    selectionStart = info?.initialSelStart ?: -1
    selectionEnd = info?.initialSelEnd ?: -1
    closeHistory()
    stopRepeating()
    page = when (inputClass) {
      InputType.TYPE_CLASS_PHONE -> Page.PHONE
      InputType.TYPE_CLASS_NUMBER, InputType.TYPE_CLASS_DATETIME -> Page.NUMBER
      else -> Page.LETTERS
    }
    shift = if (page == Page.LETTERS && !sensitive && (info?.initialCapsMode ?: 0) != 0) Shift.ON else Shift.OFF
    lastShiftTap = 0L
    if (::root.isInitialized) {
      palette = KeyboardPalette.from(resources.configuration)
      root.setBackgroundColor(palette.background)
      renderKeyboard()
    }
    if (automaticSuggestionsAllowed && suggestionsEnabled) openHistory(HistoryMode.SUGGESTIONS)
  }

  override fun onUpdateSelection(oldSelStart: Int, oldSelEnd: Int, newSelStart: Int, newSelEnd: Int, candidatesStart: Int, candidatesEnd: Int) {
    super.onUpdateSelection(oldSelStart, oldSelEnd, newSelStart, newSelEnd, candidatesStart, candidatesEnd)
    selectionStart = newSelStart
    selectionEnd = newSelEnd
    if (historyMode == HistoryMode.SUGGESTIONS) {
      main.removeCallbacks(updateSuggestions)
      main.postDelayed(updateSuggestions, 80)
    }
  }

  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    if (::root.isInitialized) {
      palette = KeyboardPalette.from(newConfig)
      root.setBackgroundColor(palette.background)
      renderKeyboard()
    }
  }

  override fun onFinishInputView(finishingInput: Boolean) {
    closeHistory()
    stopRepeating()
    super.onFinishInputView(finishingInput)
  }

  override fun onWindowHidden() {
    closeHistory()
    stopRepeating()
    if (::root.isInitialized) renderKeyboard()
    super.onWindowHidden()
  }

  override fun onDestroy() {
    closeHistory()
    stopRepeating()
    super.onDestroy()
  }

  private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()
  private val landscape get() = resources.configuration.orientation == Configuration.ORIENTATION_LANDSCAPE
  private val keyHeight get() = if (landscape) 35 else 47
  private val toolbarHeight get() = if (landscape) 32 else 39
  private val numberHeight get() = if (landscape) 30 else 37

  private fun rounded(fill: Int, radius: Int, stroke: Int? = null): GradientDrawable =
    GradientDrawable().apply {
      setColor(fill)
      cornerRadius = dp(radius).toFloat()
      if (stroke != null) setStroke(dp(1), stroke)
    }

  private fun pressedBackground(fill: Int, radius: Int, stroke: Int? = null) =
    RippleDrawable(ColorStateList.valueOf(palette.ripple), rounded(fill, radius, stroke), null)

  private fun key(spec: Key): View {
    val keyView = TextView(this).apply {
      text = spec.label
      textSize = when (spec.label) {
        "⌫", "⇧", "⇪", "☺", "←", "→", "↻" -> 19f
        else -> when (spec.style) {
          KeyStyle.LETTER -> 22f
          KeyStyle.NUMBER -> 17f
          KeyStyle.ACTION, KeyStyle.ACCENT -> 15f
          KeyStyle.TOOLBAR -> 13f
          KeyStyle.SUGGESTION -> 12f
        }
      }
      gravity = if (spec.style == KeyStyle.SUGGESTION) Gravity.CENTER_VERTICAL or Gravity.START else Gravity.CENTER
      includeFontPadding = false
      if (spec.style == KeyStyle.SUGGESTION) maxLines = 2 else setSingleLine(true)
      ellipsize = TextUtils.TruncateAt.END
      val horizontalPadding = dp(if (spec.style == KeyStyle.SUGGESTION) 6 else 2)
      setPadding(horizontalPadding, 0, horizontalPadding, 0)
      typeface = Typeface.create(if (spec.style == KeyStyle.LETTER) "sans-serif" else "sans-serif-medium", Typeface.NORMAL)
      val fill = when (spec.style) {
        KeyStyle.LETTER -> palette.key
        KeyStyle.NUMBER, KeyStyle.ACTION -> palette.action
        KeyStyle.TOOLBAR, KeyStyle.SUGGESTION -> palette.surface
        KeyStyle.ACCENT -> palette.selected
      }
      setTextColor(if (spec.style == KeyStyle.ACCENT) palette.selectedText else palette.text)
      background = pressedBackground(fill, if (spec.style == KeyStyle.TOOLBAR || spec.style == KeyStyle.SUGGESTION) 11 else 7)
      if (spec.style in setOf(KeyStyle.LETTER, KeyStyle.NUMBER, KeyStyle.ACTION, KeyStyle.ACCENT)) elevation = dp(1).toFloat()
      isClickable = true
      isFocusable = true
      contentDescription = if (spec.hint == null) spec.description else "${spec.description}, hold for ${spec.hint}"
      setOnClickListener {
        performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
        spec.action()
      }
      when {
        spec.repeat -> {
          setOnLongClickListener {
            performHapticFeedback(HapticFeedbackConstants.LONG_PRESS)
            stopRepeating()
            repeatingKey = this
            backspace()
            main.postDelayed(repeatBackspace, 80)
            true
          }
          setOnTouchListener { _, event ->
            if (event.actionMasked == MotionEvent.ACTION_UP || event.actionMasked == MotionEvent.ACTION_CANCEL) {
              stopRepeating()
            }
            false
          }
        }
        spec.longPress != null -> setOnLongClickListener {
          performHapticFeedback(HapticFeedbackConstants.LONG_PRESS)
          spec.longPress.invoke()
          true
        }
      }
    }
    val hint = spec.hint ?: return keyView
    return FrameLayout(this).apply {
      clipChildren = false
      addView(keyView, FrameLayout.LayoutParams(-1, -1))
      addView(TextView(this@CloudClipKeyboardService).apply {
        text = hint
        textSize = 9f
        setTextColor(palette.muted)
        includeFontPadding = false
        elevation = dp(2).toFloat()
        importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
      }, FrameLayout.LayoutParams(-2, -2, Gravity.TOP or Gravity.END).apply {
        topMargin = dp(3)
        marginEnd = dp(4)
      })
    }
  }

  private fun row(parent: LinearLayout, height: Int, specs: List<Key>, inset: Int = 0) {
    val line = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      isBaselineAligned = false
      setPadding(dp(inset), 0, dp(inset), 0)
    }
    for (spec in specs) {
      val params = LinearLayout.LayoutParams(0, dp(height), spec.weight).apply {
        setMargins(dp(2), dp(2), dp(2), dp(2))
      }
      line.addView(key(spec), params)
    }
    parent.addView(line, LinearLayout.LayoutParams(-1, -2))
  }

  private fun toolbarKey(label: String, weight: Float = 1f, description: String = label, selected: Boolean = false, action: () -> Unit) =
    Key(label, weight, if (selected) KeyStyle.ACCENT else KeyStyle.TOOLBAR, description, action = action)

  private fun renderKeyboard() {
    if (!::root.isInitialized) return
    stopRepeating()
    root.removeAllViews()
    keyboardRows = null
    historyPanel = null
    historyScroll = null
    if (historyMode != HistoryMode.SUGGESTIONS) renderToolbar()

    if (historyMode != HistoryMode.CLOSED) {
      historyPanel = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
      root.addView(historyPanel, LinearLayout.LayoutParams(-1, -2))
      renderHistoryPanel()
    }

    if (historyMode != HistoryMode.GRID) {
      keyboardRows = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
      root.addView(keyboardRows, LinearLayout.LayoutParams(-1, -2))
      renderKeys()
    }
  }

  private fun renderToolbar() {
    val switch = toolbarKey("Switch", 1.15f, "Switch keyboard") { picker() }
    val specs = when (historyMode) {
      HistoryMode.CLOSED -> {
        val cursor = listOf(
          toolbarKey("←", 0.75f, "Move cursor left") { cursor(KeyEvent.KEYCODE_DPAD_LEFT) },
          toolbarKey("→", 0.75f, "Move cursor right") { cursor(KeyEvent.KEYCODE_DPAD_RIGHT) },
          switch,
        )
        if (sensitive) cursor
        else listOf(toolbarKey("Suggestions", 2.2f, "Show word predictions and shared clipboard suggestions", true) {
          preferences.edit().putBoolean("clipboardSuggestions", true).apply()
          openHistory(if (automaticSuggestionsAllowed) HistoryMode.SUGGESTIONS else HistoryMode.STRIP)
        }) + cursor
      }
      HistoryMode.SUGGESTIONS -> return
      HistoryMode.STRIP -> listOf(
        if (automaticSuggestionsAllowed) toolbarKey("Suggest", 1.25f, "Return to clipboard suggestions") { returnToSuggestions() }
        else toolbarKey("Hide", 1.25f, "Hide clipboard history") { hideHistory() },
        toolbarKey("All clips", 1.5f, "Expand shared clipboard history", true) { openHistory(HistoryMode.GRID) },
        toolbarKey("↻", 0.65f, "Refresh shared clipboard") { requestHistory() },
        switch,
      )
      HistoryMode.GRID -> listOf(
        toolbarKey("Keys", 1.15f, "Return to typing with clipboard suggestions", true) { returnToSuggestions() },
        toolbarKey("Strip", 1f, "Show scrolling clipboard strip") { openHistory(HistoryMode.STRIP) },
        toolbarKey("↻", 0.65f, "Refresh shared clipboard") { requestHistory() },
        toolbarKey("Hide", 0.9f, "Hide clipboard suggestions") { hideHistory() },
      )
    }
    row(root, toolbarHeight, specs)
  }

  private fun renderKeys() {
    val parent = keyboardRows ?: return
    stopRepeating()
    parent.removeAllViews()
    when (page) {
      Page.LETTERS -> renderLetters(parent)
      Page.SYMBOLS, Page.MORE_SYMBOLS -> renderSymbols(parent)
      Page.EMOJI -> renderEmoji(parent)
      Page.NUMBER, Page.PHONE -> renderNumberPad(parent)
    }
  }

  private fun character(value: String, style: KeyStyle = KeyStyle.LETTER) = Key(value, style = style) { type(value) }

  private fun alternate(value: String, alternative: String, style: KeyStyle = KeyStyle.LETTER) =
    Key(value, style = style, longPress = { type(alternative) }, hint = alternative) { type(value) }

  private fun renderLetters(parent: LinearLayout) {
    row(parent, numberHeight, "1234567890".zip("!@#\$%^&*()").map { (digit, symbol) ->
      alternate(digit.toString(), symbol.toString(), KeyStyle.NUMBER)
    })

    val accents = mapOf('a' to 'á', 'e' to 'é', 'i' to 'í', 'o' to 'ó', 'u' to 'ú', 'n' to 'ñ', 'c' to 'ç')
    fun letters(value: String) = value.map { letter ->
      val label = if (shift == Shift.OFF) letter.toString() else letter.uppercaseChar().toString()
      val accent = accents[letter]
      if (accent == null) character(label)
      else alternate(label, if (shift == Shift.OFF) accent.toString() else accent.uppercaseChar().toString())
    }

    row(parent, keyHeight, letters("qwertyuiop"))
    row(parent, keyHeight, letters("asdfghjkl"), inset = 17)
    val shiftLabel = if (shift == Shift.LOCKED) "⇪" else "⇧"
    val shiftDescription = when (shift) {
      Shift.OFF -> "Shift"
      Shift.ON -> "Shift on"
      Shift.LOCKED -> "Caps lock on"
    }
    val shiftKey = Key(
      shiftLabel, 1.4f, if (shift == Shift.OFF) KeyStyle.ACTION else KeyStyle.ACCENT,
      shiftDescription,
      longPress = {
        shift = if (shift == Shift.LOCKED) Shift.OFF else Shift.LOCKED
        lastShiftTap = 0
        renderKeys()
      },
    ) { toggleShift() }
    row(parent, keyHeight, listOf(shiftKey) + letters("zxcvbnm") + deleteKey(1.4f))
    renderBottomRow(parent, "?123", Page.SYMBOLS)
  }

  private fun renderSymbols(parent: LinearLayout) {
    val more = page == Page.MORE_SYMBOLS
    val lines = if (more) {
      listOf("1234567890", "[]{}<>^~`", "_=\\|*€£¥", ".,:;!?")
    } else {
      listOf("1234567890", "@#\$%&-+()", "!?/:;'\"", "_=\\|*<>")
    }
    lines.forEachIndexed { index, letters ->
      val specs = letters.map { character(it.toString(), if (index == 0) KeyStyle.NUMBER else KeyStyle.LETTER) }
      if (index == lines.lastIndex) {
        val swap = Key(if (more) "1/2" else "2/2", 1.25f, KeyStyle.ACTION, "More symbols") {
          changePage(if (more) Page.SYMBOLS else Page.MORE_SYMBOLS)
        }
        row(parent, keyHeight, listOf(swap) + specs + deleteKey(1.25f))
      } else {
        row(parent, if (index == 0) numberHeight else keyHeight, specs)
      }
    }
    renderBottomRow(parent, "ABC", Page.LETTERS)
  }

  private fun renderEmoji(parent: LinearLayout) {
    val groups = listOf(
      listOf("😊", "😂", "❤️", "👍", "🙌", "🙏", "🎉", "🔥"),
      listOf("😀", "😍", "🥰", "😎", "🤔", "😅", "😭", "✨"),
      listOf("👌", "👋", "🤝", "💪", "👏", "🤞", "💯", "✅"),
      listOf("🌟", "🚀", "💡", "📌", "📎", "📱", "💻", "🌍"),
    )
    groups.forEach { group -> row(parent, keyHeight, group.map { character(it) }) }
    row(parent, keyHeight, listOf(
      Key("ABC", 1.3f, KeyStyle.ACTION, "Alphabet keyboard") { changePage(Page.LETTERS) },
      Key("?123", 1.3f, KeyStyle.ACTION, "Symbols keyboard") { changePage(Page.SYMBOLS) },
      spaceKey(3f),
      deleteKey(1.2f),
      enterKey(1.5f),
    ))
  }

  private fun renderNumberPad(parent: LinearLayout) {
    for (digits in listOf("123", "456", "789")) {
      row(parent, keyHeight, digits.map { character(it.toString()) })
    }
    if (page == Page.PHONE) {
      row(parent, keyHeight, listOf(
        character("*"),
        Key("0", longPress = { type("+") }) { type("0") },
        character("#"),
        deleteKey(),
      ))
    } else {
      row(parent, keyHeight, listOf(character("-"), character("0"), character("."), deleteKey()))
    }
    row(parent, keyHeight, listOf(
      Key("ABC", 1f, KeyStyle.ACTION, "Alphabet keyboard") { changePage(Page.LETTERS) },
      enterKey(2f),
    ))
  }

  private fun renderBottomRow(parent: LinearLayout, label: String, destination: Page) {
    row(parent, keyHeight, listOf(
      Key(label, 1.25f, KeyStyle.ACTION, if (destination == Page.LETTERS) "Alphabet keyboard" else "Symbols keyboard") { changePage(destination) },
      Key("☺", 0.9f, KeyStyle.ACTION, "Emoji keyboard") { changePage(Page.EMOJI) },
      alternate(",", ";", KeyStyle.ACTION),
      spaceKey(4.2f),
      alternate(".", "?", KeyStyle.ACTION),
      enterKey(1.45f),
    ))
  }

  private fun spaceKey(weight: Float) = Key("Space", weight, KeyStyle.LETTER, "Space", longPress = { picker() }) { type(" ") }
  private fun deleteKey(weight: Float = 1f) = Key("⌫", weight, KeyStyle.ACTION, "Backspace", repeat = true) { backspace() }

  private fun enterKey(weight: Float): Key {
    val info = currentInputEditorInfo
    val action = (info?.imeOptions ?: 0) and EditorInfo.IME_MASK_ACTION
    val noEnterAction = ((info?.imeOptions ?: 0) and EditorInfo.IME_FLAG_NO_ENTER_ACTION) != 0
    val label = if (noEnterAction) "Enter" else info?.actionLabel?.toString()?.takeIf { it.isNotBlank() } ?: when (action) {
      EditorInfo.IME_ACTION_GO -> "Go"
      EditorInfo.IME_ACTION_SEARCH -> "Search"
      EditorInfo.IME_ACTION_SEND -> "Send"
      EditorInfo.IME_ACTION_NEXT -> "Next"
      EditorInfo.IME_ACTION_DONE -> "Done"
      EditorInfo.IME_ACTION_PREVIOUS -> "Prev"
      else -> "Enter"
    }
    return Key(label, weight, KeyStyle.ACCENT, label) { enter() }
  }

  private fun changePage(next: Page) {
    page = next
    lastShiftTap = 0L
    renderKeys()
  }

  private fun toggleShift() {
    val now = SystemClock.uptimeMillis()
    shift = when {
      shift == Shift.LOCKED -> Shift.OFF
      now - lastShiftTap < 350 && lastShiftTap != 0L -> Shift.LOCKED
      shift == Shift.ON -> Shift.OFF
      else -> Shift.ON
    }
    lastShiftTap = if (shift == Shift.LOCKED) 0L else now
    renderKeys()
  }

  private fun type(text: String) {
    val connection = currentInputConnection ?: return
    connection.commitText(text, 1)
    lastShiftTap = 0L
    if (page == Page.LETTERS && shift != Shift.LOCKED) {
      val next = if (shift == Shift.ON && text.any { it.isLetter() }) Shift.OFF
      else if (!sensitive && text.lastOrNull()?.isWhitespace() == true &&
        runCatching { connection.getCursorCapsMode(currentInputEditorInfo?.inputType ?: 0) }.getOrDefault(0) != 0) Shift.ON
      else shift
      if (next != shift) {
        shift = next
        renderKeys()
      }
    }
  }

  private fun stopRepeating() {
    repeatingKey = null
    main.removeCallbacks(repeatBackspace)
  }

  private fun backspace() {
    val connection = currentInputConnection ?: return
    if (!connection.getSelectedText(0).isNullOrEmpty()) connection.commitText("", 1)
    else if (!connection.deleteSurroundingTextInCodePoints(1, 0)) connection.deleteSurroundingText(1, 0)
  }

  private fun cursor(code: Int) {
    currentInputConnection?.sendKeyEvent(KeyEvent(KeyEvent.ACTION_DOWN, code))
    currentInputConnection?.sendKeyEvent(KeyEvent(KeyEvent.ACTION_UP, code))
  }

  private fun enter() {
    val info = currentInputEditorInfo
    val action = (info?.imeOptions ?: 0) and EditorInfo.IME_MASK_ACTION
    val noEnterAction = ((info?.imeOptions ?: 0) and EditorInfo.IME_FLAG_NO_ENTER_ACTION) != 0
    val connection = currentInputConnection ?: return
    if (!noEnterAction && info?.actionLabel != null && info.actionId != 0) {
      connection.performEditorAction(info.actionId)
    } else if (!noEnterAction && action != EditorInfo.IME_ACTION_NONE && action != EditorInfo.IME_ACTION_UNSPECIFIED) {
      connection.performEditorAction(action)
    } else if (!connection.commitText("\n", 1)) {
      cursor(KeyEvent.KEYCODE_ENTER)
    }
  }

  private fun picker() {
    (getSystemService(INPUT_METHOD_SERVICE) as InputMethodManager).showInputMethodPicker()
  }

  private fun openHistory(mode: HistoryMode) {
    if (sensitive || mode == HistoryMode.CLOSED || (getSystemService(KEYGUARD_SERVICE) as KeyguardManager).isDeviceLocked) return
    val opening = historyMode == HistoryMode.CLOSED
    historyMode = mode
    if (opening) {
      historyStatus = "loading"
      clips = emptyList()
      KeyboardHistory.open(::receiveHistory)
    }
    renderKeyboard()
    if (opening) requestHistory()
  }

  private fun returnToSuggestions() {
    openHistory(if (automaticSuggestionsAllowed) HistoryMode.SUGGESTIONS else HistoryMode.STRIP)
  }

  private fun hideHistory() {
    preferences.edit().putBoolean("clipboardSuggestions", false).apply()
    closeHistory()
    renderKeyboard()
  }

  private fun currentPrefix(): String? {
    if (sensitive || selectionStart < 0 || selectionStart != selectionEnd) return null
    // Use only a short prefix from the current editor, locally and transiently.
    val before = runCatching { currentInputConnection?.getTextBeforeCursor(48, 0)?.toString() }.getOrNull().orEmpty()
    return before.takeLastWhile { it.isLetterOrDigit() }.takeIf { it.length >= 2 }
  }

  private fun suggestedWords(): List<String> {
    if (sensitive || !suggestionsEnabled) return emptyList()
    val prefix = currentPrefix() ?: return emptyList()
    return LocalWords.complete(prefix, 2)
  }

  private fun commitWordCompletion(word: String) {
    if (historyMode == HistoryMode.CLOSED || sensitive) return
    val connection = currentInputConnection ?: return
    val prefix = currentPrefix()
    // Replace just the typed prefix, the same way a clipboard completion does.
    val completing = prefix != null && selectionEnd >= prefix.length && runCatching {
      connection.setComposingRegion(selectionEnd - prefix.length, selectionEnd)
    }.getOrDefault(false)
    if (connection.commitText("$word ", 1)) {
      val resetShift = page == Page.LETTERS && shift == Shift.ON
      if (resetShift) {
        shift = Shift.OFF
        renderKeys()
      }
    } else if (completing) connection.finishComposingText()
  }

  private fun suggestedClips(): List<Clip> {
    if (sensitive || clips.isEmpty() || (getSystemService(KEYGUARD_SERVICE) as KeyguardManager).isDeviceLocked) return emptyList()
    val prefix = currentPrefix()
    val unique = clips.distinctBy { it.content }
    return if (prefix == null) unique.take(3) else unique.sortedByDescending {
      it.content.trimStart().startsWith(prefix, ignoreCase = true)
    }.take(3)
  }

  private fun pasteClip(clip: Clip, completePrefix: Boolean = false) {
    val keyguard = getSystemService(KEYGUARD_SERVICE) as KeyguardManager
    if (historyMode == HistoryMode.CLOSED || sensitive || keyguard.isDeviceLocked || clip !in clips) return
    val connection = currentInputConnection ?: return
    val prefix = if (completePrefix) currentPrefix() else null
    // A contextual suggestion can replace just the matching word prefix. Use
    // the editor's composing region so replacement happens with the commit.
    val completing = prefix != null && clip.content.trimStart().startsWith(prefix, ignoreCase = true) &&
      selectionEnd >= prefix.length && runCatching {
        connection.setComposingRegion(selectionEnd - prefix.length, selectionEnd)
      }.getOrDefault(false)
    if (connection.commitText(clip.content, 1)) {
      val resetShift = page == Page.LETTERS && shift == Shift.ON
      if (resetShift) shift = Shift.OFF
      if (historyMode == HistoryMode.GRID) returnToSuggestions()
      else if (resetShift) renderKeys()
    } else if (completing) connection.finishComposingText()
  }

  private fun renderSuggestionRow(panel: LinearLayout) {
    val clipsButton = Key("Clips", 0.92f, KeyStyle.ACCENT, "Open full shared clipboard history; hold for scrolling strip",
      longPress = { openHistory(HistoryMode.STRIP) }) { openHistory(HistoryMode.GRID) }
    val hideButton = toolbarKey("×", 0.53f, "Hide word predictions and clipboard suggestions") { hideHistory() }
    // Word completions come first, from the bundled local dictionary; clipboard
    // matches fill whatever slots are left, up to three suggestions total.
    val words = suggestedWords()
    val wordChips = words.map { word ->
      Key(word, 1f, KeyStyle.SUGGESTION, "Insert \"$word\"") { commitWordCompletion(word) }
    }
    visibleSuggestions = if (historyStatus == "ready") suggestedClips() else emptyList()
    val clipChips = visibleSuggestions.take((3 - wordChips.size).coerceAtLeast(0)).map { clip ->
      val preview = clip.content.replace(Regex("\\s+"), " ").trim().take(90).ifEmpty { "Clipboard text" }
      Key(preview, 1.35f, KeyStyle.SUGGESTION, "Paste $preview from ${clip.deviceName}") { pasteClip(clip, completePrefix = true) }
    }
    val items = if (wordChips.isNotEmpty() || clipChips.isNotEmpty()) wordChips + clipChips else {
      val label = when (historyStatus) {
        "ready" -> "No shared clips"
        "locked" -> "Pair or unlock CloudClip"
        "error" -> "Tap to retry"
        else -> "Loading clips…"
      }
      listOf(toolbarKey(label, 4.05f, label) {
        if (historyStatus == "locked") openHistory(HistoryMode.GRID)
        else requestHistory()
      })
    }
    row(panel, toolbarHeight, listOf(clipsButton) + items + hideButton)
  }

  private fun renderHistoryPanel() {
    val panel = historyPanel ?: return
    val x = (historyScroll as? HorizontalScrollView)?.scrollX ?: 0
    val y = (historyScroll as? ScrollView)?.scrollY ?: 0
    panel.removeAllViews()
    historyScroll = null
    if (historyMode == HistoryMode.SUGGESTIONS) {
      renderSuggestionRow(panel)
      return
    }
    val message = when (historyStatus) {
      "ready" -> if (clips.isEmpty()) "No shared clips yet." else if (historyMode == HistoryMode.STRIP) "Recent clips · tap to paste" else "Shared history · ${clips.size} clips"
      "locked" -> "Pair a desktop or unlock CloudClip to see your clips."
      "error" -> "Couldn't refresh shared clips. Tap refresh to retry."
      else -> "Loading shared clips…"
    }
    val status = TextView(this).apply {
      text = message
      textSize = 12f
      setTextColor(palette.muted)
      setPadding(dp(7), dp(5), dp(7), dp(4))
      accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
    }
    panel.addView(status, LinearLayout.LayoutParams(-1, -2))

    if (historyStatus == "ready" && clips.isNotEmpty()) {
      if (historyMode == HistoryMode.STRIP) renderClipStrip(panel, x)
      else renderClipGrid(panel, y)
    } else if (historyStatus == "locked") {
      row(panel, toolbarHeight, listOf(toolbarKey("Open CloudClip", selected = true) {
        packageManager.getLaunchIntentForPackage(packageName)?.let {
          startActivity(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }
      }))
    }
  }

  private fun renderClipStrip(panel: LinearLayout, previousX: Int) {
    val height = if (landscape) 56 else 69
    val scroll = HorizontalScrollView(this).apply {
      isHorizontalScrollBarEnabled = false
      clipToPadding = false
      setPadding(dp(2), 0, dp(2), dp(3))
    }
    val cards = LinearLayout(this)
    for (clip in clips) {
      val params = LinearLayout.LayoutParams(dp(152), dp(height - 5)).apply {
        setMargins(dp(2), dp(1), dp(2), dp(1))
      }
      cards.addView(clipCard(clip, compact = true), params)
    }
    scroll.addView(cards)
    panel.addView(scroll, LinearLayout.LayoutParams(-1, dp(height)))
    historyScroll = scroll
    scroll.post { scroll.scrollTo(previousX, 0) }
  }

  private fun renderClipGrid(panel: LinearLayout, previousY: Int) {
    val scroll = ScrollView(this).apply {
      isFillViewport = false
      setPadding(dp(2), 0, dp(2), dp(3))
    }
    val cards = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
    for (pair in clips.chunked(2)) {
      val line = LinearLayout(this)
      for (clip in pair) {
        val params = LinearLayout.LayoutParams(0, dp(88), 1f).apply {
          setMargins(dp(3), dp(3), dp(3), dp(3))
        }
        line.addView(clipCard(clip, compact = false), params)
      }
      if (pair.size == 1) line.addView(View(this), LinearLayout.LayoutParams(0, dp(88), 1f))
      cards.addView(line, LinearLayout.LayoutParams(-1, -2))
    }
    scroll.addView(cards)
    val height = if (landscape) 150 else (resources.configuration.screenHeightDp * 0.36).toInt().coerceIn(190, 290)
    panel.addView(scroll, LinearLayout.LayoutParams(-1, dp(height)))
    historyScroll = scroll
    scroll.post { scroll.scrollTo(0, previousY) }
  }

  private fun clipCard(clip: Clip, compact: Boolean): LinearLayout = LinearLayout(this).apply {
    orientation = LinearLayout.VERTICAL
    setPadding(dp(10), dp(7), dp(10), dp(7))
    background = pressedBackground(palette.surface, 11, palette.outline)
    val preview = clip.content.take(if (compact) 80 else 180)
    val previewText = TextView(this@CloudClipKeyboardService).apply {
      text = preview
      textSize = if (compact) 13f else 15f
      setTextColor(palette.text)
      maxLines = if (compact) 2 else 3
      ellipsize = TextUtils.TruncateAt.END
      includeFontPadding = false
    }
    addView(previewText, LinearLayout.LayoutParams(-1, 0, 1f))
    val device = TextView(this@CloudClipKeyboardService).apply {
      text = clip.deviceName
      textSize = 10.5f
      setTextColor(palette.muted)
      setSingleLine(true)
      ellipsize = TextUtils.TruncateAt.END
      includeFontPadding = false
    }
    addView(device, LinearLayout.LayoutParams(-1, -2))
    isClickable = true
    isFocusable = true
    contentDescription = "Paste ${preview.take(100)} from ${clip.deviceName}"
    setOnClickListener {
      performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
      pasteClip(clip)
    }
  }

  private fun receiveHistory(result: String, entries: JSONArray) {
    if (historyMode == HistoryMode.CLOSED || sensitive) return
    if ((getSystemService(KEYGUARD_SERVICE) as KeyguardManager).isDeviceLocked) {
      closeHistory()
      renderKeyboard()
      return
    }
    detachStartupListener()
    main.removeCallbacks(timeout)
    main.removeCallbacks(refresh)
    historyLoading = false
    val next = if (result == "ready") {
      (0 until entries.length()).mapNotNull { index ->
        val entry = entries.optJSONObject(index) ?: return@mapNotNull null
        val content = entry.optString("content")
        if (content.isEmpty()) null else Clip(content, entry.optString("deviceName", "CloudClip"))
      }
    } else emptyList()
    if (historyStatus != result || clips != next) {
      historyStatus = result
      clips = next
      renderHistoryPanel()
    }
    if (result == "ready" || result == "error") main.postDelayed(refresh, 15000)
  }

  private fun requestHistory() {
    if (historyMode == HistoryMode.CLOSED || sensitive || historyLoading) return
    main.removeCallbacks(refresh)
    main.removeCallbacks(timeout)
    detachStartupListener()
    historyLoading = true
    // Keep the existing cards visible during a successful periodic refresh.
    if (clips.isEmpty() && historyStatus != "loading") {
      historyStatus = "loading"
      renderHistoryPanel()
    }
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
    historyMode = HistoryMode.CLOSED
    main.removeCallbacks(refresh)
    main.removeCallbacks(timeout)
    main.removeCallbacks(updateSuggestions)
    detachStartupListener()
    KeyboardHistory.close()
    clips = emptyList()
    visibleSuggestions = emptyList()
    historyStatus = "loading"
    historyLoading = false
    historyPanel?.removeAllViews()
    historyPanel = null
    historyScroll = null
  }
}
