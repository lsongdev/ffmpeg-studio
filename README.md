# FFmpeg Studio

[Open the app](https://lsong.org/ffmpeg-studio/). Files are processed
in the browser, not uploaded. The app uses the single-threaded FFmpeg
module in [lsongdev/scripts](https://github.com/lsongdev/scripts/tree/master/ffmpeg).

- **输入** — pick or drop a media file; supported videos show thumbnails.
- **处理** — choose a preset, or open 高级参数 for the global/input/output
  arguments and command preview.
- **输出** — choose a format, then preview or download the result.

The three panels sit side by side on desktop and stack on narrower screens.
Export and saving share one bottom action; previews and advanced parameters
open in dialogs. Install from the browser menu, or Safari's Share → Add
to Home Screen. The first run needs a network connection for the
conversion engine. Large files are limited by browser memory.

For local development, serve this directory over HTTP (for example
`python3 -m http.server 8000`). Run the argument tests with
`node --test command.test.mjs`.
