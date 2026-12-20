# FFmpeg Studio

[Open the app](https://lsong.org/ffmpeg-studio/). Files are processed
in the browser, not uploaded. The app uses the single-threaded FFmpeg
module in [lsongdev/scripts](https://github.com/lsongdev/scripts/tree/master/ffmpeg).

- **输入** — pick or drop several media files, or add a recording. Each file retains its settings and is edited/exported independently.
- **编辑** — switch between precise trimming, aspect-preserving resize, audio extraction and advanced presets.
- **输出** — choose a filename and format, then preview or download the result.
- **转换日志** — below the output panel, the log header shows progress and status; expand it to inspect FFmpeg output and errors.

Editing is the main workspace. Desktop keeps source on the left and export on the right; the desktop document stays within the viewport and long content scrolls inside its panel. Narrow touch screens use a single scrollable page. The trim timeline supports frame thumbnails, scrubbing, draggable in/out points and previewing the selected range.
The preview can switch between the original and the exported file. Recording opens in a dialog. The vertical tools list keeps sections open independently. Check each effect you want to apply; use the export panel to choose video, audio, a still frame, or GIF. No FFmpeg arguments are needed. The optional Advanced section in the export panel accepts selected export flags, for example `-crf 20 -r 30` for video or `-ar 48000 -ac 2` for audio. It cannot change inputs or output destinations. Install from the browser menu, or Safari's Share → Add
to Home Screen. The first run needs a network connection for the
conversion engine. Large files are limited by browser memory.

For local development, serve this directory over HTTP (for example
`python3 -m http.server 8000`). Run the operation tests with
`node --test *.test.mjs`.
