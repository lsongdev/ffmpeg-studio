// Tokenize FFmpeg arguments without passing them through a shell.
export function parseArgs(text) {
  const args = [];
  let value = '', quote = '', started = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '\\' && quote !== "'" && /[\\'"\s]/.test(text[i + 1] || '')) {
      value += text[++i];
    } else if (quote) {
      if (ch === quote) quote = '';
      else value += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (started) args.push(value);
      value = '';
      started = false;
      continue;
    } else {
      value += ch;
    }
    started = true;
  }
  if (quote) throw new Error('参数中的引号没有闭合');
  if (started) args.push(value);
  return args;
}

export function toggleOpt(text, option) {
  let current;
  try { current = parseArgs(text); } catch { return text; }
  const addition = parseArgs(option);
  // Each quick option either has one value per flag or is a switch.
  const flags = new Map();
  for (let i = 0; i < addition.length; i += 2) flags.set(addition[i], addition[i + 1]);
  const matches = current.some((_, i) => addition.every((part, offset) => current[i + offset] === part));
  const next = [];
  for (let i = 0; i < current.length; i++) {
    if (!flags.has(current[i])) next.push(current[i]);
    else if (flags.get(current[i]) !== undefined && i + 1 < current.length) i++;
  }
  const serialize = (arg) => !arg || /["'\s\\]/.test(arg) ? '"' + arg.replace(/["\\]/g, '\\$&') + '"' : arg;
  return [...next.map(serialize), ...(matches ? [] : [option])].join(' ');
}

export function outputName(name, extension) {
  return (name.replace(/\.[^.]+$/, '') || 'output') + '-converted.' + extension;
}
