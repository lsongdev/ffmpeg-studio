export const tools = [['trim','裁切'],['resize','分辨率'],['audio','提取音频'],['more','更多']];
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

export function presetFormats(id, file) {
  if (id === 'audio-convert' || id === 'compress-audio') return audioFormats;
  if (id === 'volume-adjust' && isAudio(file)) return audioFormats;
  if (id === 'transcode-video') return ['mp4','mov','mkv'];
  if (id === 'thumbnail') return ['jpg','png'];
  if (id === 'gif-optimize') return ['gif'];
  return videoFormats;
}

export function presetArgs(id, settings, ext, duration) {
  const choice = (key, values) => {
    if (!values.includes(settings[key])) throw new Error('请选择有效的处理参数。');
    return settings[key];
  };
  const number = (key, min, max) => {
    const value = Number(settings[key]);
    if (settings[key] === '' || !Number.isFinite(value) || value < min || value > max)
      throw new Error('处理参数超出有效范围。');
    return value;
  };
  const videoOnly = ['-map','0:v:0', '-map','0:a?'];
  switch (id) {
    case 'transcode-video':
      return { input: [], output: [...videoOnly,'-c:v','libx264','-preset',
        choice('encoderSpeed',['ultrafast','medium','slow']),'-crf',choice('crf',['18','23','28']),'-c:a','aac','-b:a','128k'] };
    case 'compress-audio':
    case 'audio-convert':
      return toolArgs('audio',settings,ext,duration);
    case 'mute-video': return { input: [], output: ['-map','0:v:0','-an'] };
    case 'volume-adjust':
      return { input: [], output: ['-af','volume=' + number('gain',0,400)/100,
        ...(audioCodecs[ext] ? ['-vn','-c:a',audioCodecs[ext]] : [])] };
    case 'rotate-90': {
      const filter = { '90':'transpose=1', '180':'hflip,vflip', '270':'transpose=2' }[choice('rotation',['90','180','270'])];
      return { input: [], output: [...videoOnly,'-vf',filter] };
    }
    case 'flip-h':
    case 'flip-v': return { input: [], output: [...videoOnly,'-vf',id === 'flip-h' ? 'hflip' : 'vflip'] };
    case 'speed-2x': {
      const speed = choice('speed',['0.5','0.75','1','1.25','1.5','2']);
      return { input: [], output: [...videoOnly,'-vf','setpts=PTS/' + speed,'-af','atempo=' + speed] };
    }
    case 'thumbnail': {
      const time = number('capture',0,duration ? Math.max(0,duration-.001) : Number.MAX_SAFE_INTEGER);
      return { input: ['-ss',String(time)], output: ['-map','0:v:0','-frames:v','1','-q:v','2'] };
    }
    case 'gif-optimize': {
      const fps = choice('gifFps',['8','10','15','20']), width = choice('gifWidth',['240','360','480','720']);
      return { input: [], output: ['-vf',`fps=${fps},scale='min(iw,${width})':-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse`] };
    }
    default: throw new Error('请先选择处理工具。');
  }
}
