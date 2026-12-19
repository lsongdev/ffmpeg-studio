export const tools = [
  ['trim', '裁切'], ['resize', '分辨率'], ['audio', '提取音频'], ['more', '更多'],
];
export const audioFormats = ['mp3','m4a','wav','flac','ogg','aac'];
export const videoFormats = ['mp4','webm','mov','mkv'];
const audioCodecs = { mp3: 'libmp3lame', m4a: 'aac', aac: 'aac', wav: 'pcm_s16le', flac: 'flac', ogg: 'libvorbis' };
export const isAudio = (file) => Boolean(file && (file.type.startsWith('audio/') || /\.(mp3|m4a|wav|flac|aac|ogg|opus)$/i.test(file.name)));
export const inputStem = (name) => (name || '').replace(/\.[^.]+$/, '');
export function namedOutput(name, fallback, ext) {
  const stem = name.trim().replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, '_').replace(/[. ]+$/, '');
  // Permit a full filename without appending the chosen extension twice.
  return ((stem || fallback).replace(new RegExp('\\.' + ext + '$', 'i'), '') || 'output') + '.' + ext;
}
export function toolArgs(tool, settings, ext, duration) {
  const input = [], output = [];
  if (tool === 'trim') {
    const start = Number(settings.start || 0);
    const end = settings.end === '' ? null : Number(settings.end);
    if (!Number.isFinite(start) || start < 0 || (end !== null && (!Number.isFinite(end) || end <= start)))
      throw new Error('结束时间必须大于开始时间。');
    if (duration && (start >= duration || (end !== null && end > Math.ceil(duration * 100) / 100)))
      throw new Error('裁切时间超过了原文件时长。');
    if (start) input.push('-ss', String(start));
    if (end !== null) output.push('-t', (end - start).toFixed(3));
    // Re-encode for accurate boundaries rather than cutting at the closest keyframe.
    if (audioCodecs[ext]) output.push('-vn', '-c:a', audioCodecs[ext]);
  } else if (tool === 'resize') {
    const height = Number(settings.height);
    if (![360,480,720,1080,1440,2160].includes(height)) throw new Error('请选择目标分辨率。');
    output.push('-vf', 'scale=-2:' + height, '-map', '0:v:0', '-map', '0:a?');
  } else if (tool === 'audio') {
    if (!audioCodecs[ext]) throw new Error('请在输出区选择音频格式。');
    output.push('-map', '0:a:0', '-vn', '-c:a', audioCodecs[ext]);
    if (ext !== 'wav' && ext !== 'flac') {
      if (!['96','128','192','256','320'].includes(settings.bitrate)) throw new Error('请选择音频码率。');
      output.push('-b:a', settings.bitrate + 'k');
    }
  }
  return { input, output };
}
