# FFmpeg Studio

[Open the app](https://lsong.org/ffmpeg-studio/). Files are processed
in the browser, not uploaded. The app uses the single-threaded FFmpeg
module in [lsongdev/scripts](https://github.com/lsongdev/scripts/tree/master/ffmpeg).

- **输入** — pick or drop a media file, or record audio in a dialog.
- **处理** — switch between precise trimming, aspect-preserving resize, audio extraction and advanced presets.
- **输出** — choose a filename and format, then preview or download the result.

The Image Lab–inspired workspace puts the editing controls, a wide live preview, and export side by side on desktop. Phones show the preview first, then tools and export.
The preview can switch between the original and the exported file. Recording, frame thumbnails, and advanced parameters open in dialogs. Install from the browser menu, or Safari's Share → Add
to Home Screen. The first run needs a network connection for the
conversion engine. Large files are limited by browser memory.

For local development, serve this directory over HTTP (for example
`python3 -m http.server 8000`). Run the argument tests with
`node --test command.test.mjs`.
