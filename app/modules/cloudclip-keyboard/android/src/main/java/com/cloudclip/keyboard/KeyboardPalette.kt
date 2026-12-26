package com.cloudclip.keyboard

import android.content.res.Configuration
import android.graphics.Color

/** CloudClip's keyboard surfaces in the system light and dark modes. */
internal data class KeyboardPalette(
  val background: Int,
  val key: Int,
  val action: Int,
  val selected: Int,
  val selectedText: Int,
  val text: Int,
  val muted: Int,
  val surface: Int,
  val outline: Int,
  val ripple: Int,
) {
  companion object {
    private fun color(hex: String) = Color.parseColor(hex)

    fun from(configuration: Configuration): KeyboardPalette {
      val dark = (configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES
      return if (dark) {
        KeyboardPalette(
          background = color("#171C25"),
          key = color("#303A49"),
          action = color("#242D3B"),
          selected = color("#B9A7FF"),
          selectedText = color("#211938"),
          text = color("#F1F3F8"),
          muted = color("#AAB7C8"),
          surface = color("#212A37"),
          outline = color("#414D5E"),
          ripple = color("#40FFFFFF"),
        )
      } else {
        KeyboardPalette(
          background = color("#E8EBF2"),
          key = color("#FFFFFF"),
          action = color("#D7DDEA"),
          selected = color("#6252A0"),
          selectedText = color("#FFFFFF"),
          text = color("#232C3D"),
          muted = color("#525F73"),
          surface = color("#F5F7FB"),
          outline = color("#D0D6E3"),
          ripple = color("#260D1730"),
        )
      }
    }
  }
}
