// FFmpeg's -progress pipe:1 emits output timestamps in microseconds.
// The wrapper's progress ratio instead uses the original input duration and
// can emit 1 before the output file is ready.
export function trackConversion(duration, report, finish) {
  let elapsed = null;
  let highest = -1;
  let ended = false;
  return (message) => {
    if (ended) return;
    for (const line of message.split(/\r?\n/)) {
      const value = /^out_time_us=(-?\d+|N\/A)$/.exec(line.trim());
      if (value) {
        elapsed = Number(value[1]);
      } else if (line.trim() === 'progress=end') {
        ended = true;
        finish();
        return;
      } else if (line.trim() === 'progress=continue') {
        if (Number.isFinite(duration) && duration > 0 && Number.isFinite(elapsed) && elapsed >= 0) {
          const percent = Math.floor(elapsed / (duration * 1e6) * 100);
          if (percent >= 100) {
            ended = true;
            finish();
            return;
          }
          if (percent > highest) {
            highest = percent;
            report(percent);
          }
        }
        elapsed = null;
      }
    }
  };
}
