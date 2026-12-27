# Reel text overlays

`reel-overlays.html` is the animated text layer for the [launch reel](../instagram-launch-reel.md).
One self-contained file, no build step, no network. 1080 × 1920, 34.0 s, brand colors and the real
logo mark from `app/assets/brand/logo.svg`.

## Preview

Open the file in a browser. Controls are bottom-right.

| Key | Action |
|-----|--------|
| `space` | play / pause |
| `1`–`8` | jump to a shot |
| `←` `→` | ±1 second |
| `C` | cycle background: mock footage → transparent → green → magenta → paper → ink |
| `G` | safe-area guides (Instagram caption zone, action rail) |
| `S` | legibility scrim |
| `R` / `esc` | record mode on / off |

"Mock footage" is a neutral gradient for judging contrast — never record against it.

## Getting it out as video

**OBS, with real transparency — the good path.** Add a *Browser* source, tick **Local file**,
point it at `reel-overlays.html`, set width 1080 and height 1920, and append `?record=1` to the
URL field if you use the URL box instead. Alpha is preserved, so the overlay composites straight
over your footage with no keying. The page renders at exactly 1080 × 1920 regardless of your
monitor size.

**Screen recording instead.** Open `reel-overlays.html?record=1&bg=green`, go fullscreen, and
record the window; key out `#00B140` in your editor. Use `&bg=magenta` if your footage has green
in it. Avoid keying against the violet — it is close enough to magenta to fray the edges.

**Stills.** Pause on any shot and screenshot for carousel slides or the cover frame.

## Editing it

Each shot is one `.cue` block in the HTML with `data-in` and `data-out` in seconds; each `.line`
inside carries `data-d`, its stagger delay. Change the words in place. Two things to respect:

- Lines are set `text-wrap:nowrap` on purpose, so motion stays deterministic — break lines yourself
  with separate `.line` divs rather than letting the browser wrap. The column is 814 px wide.
- Keep copy above the caption zone. The cue block is anchored 470 px from the bottom for that reason.

If you change the total length, update `DUR` at the top of the script and the `max` on the scrubber.

## Rendering it to video

If you'd rather drop one clip on the timeline than screen-record the browser, render it:

```sh
npm install puppeteer-core          # drives headless Edge; no Chromium download
node render-overlays.mjs ./render/frames
bash encode.sh ./render/frames ./render
```

`render-overlays.mjs` drives any Chromium (it defaults to the Edge that ships with Windows; set
`CHROME` to override), steps the page frame by frame through `window.REEL.seek()`, and screenshots
each one with `omitBackground` so the alpha channel survives. 1020 frames at 30 fps, around 20
minutes. `encode.sh` then produces two files — set `FFMPEG` if ffmpeg is not on your PATH.

| File | Codec | Use |
|------|-------|-----|
| `cloudclip-reel-overlays.webm` | VP9 + alpha | small; DaVinci Resolve, After Effects, web |
| `cloudclip-reel-overlays.mov` | QuickTime Animation (RLE) + alpha | universal in editors, larger |

Both carry a real alpha channel, so there is nothing to key — drop the clip on a track above your
footage and it composites straight away.

Pass `--noscrim` to `render-overlays.mjs` for a version without the legibility gradient, if you'd
rather grade that yourself. Output lands in `render/`, which is gitignored: the video is large and
reproducible from the HTML, so it is deliberately not committed.
