import { audioFormats, videoFormats, toolArgs } from './operations.js?v=tools';
import { extraOptions } from './extra-options.js';

export const modes = {
  video: { label:'视频', formats:videoFormats },
  audio: { label:'音频', formats:audioFormats },
  frame: { label:'封面', formats:['jpg','png'] },
  gif: { label:'GIF', formats:['gif'] },
};
export const groups = [
  {id:'trim',label:'裁切片段',tag:'TRIM',modes:['video','audio','frame','gif']},
  {id:'resize',label:'调整分辨率',tag:'SIZE',modes:['video','frame','gif']},
  {id:'geometry',label:'旋转和翻转',tag:'TRANSFORM',modes:['video','frame','gif']},
  {id:'speed',label:'播放速度',tag:'SPEED',modes:['video','audio','gif']},
  {id:'volume',label:'音量',tag:'VOLUME',modes:['video','audio']},
  {id:'mute',label:'移除音轨',tag:'MUTE',modes:['video']},
  {id:'encoding',label:'画质和编码速度',tag:'ENCODE',modes:['video']},
];

export const defaults = {
  start:'0',end:'',height:'720',bitrate:'192',rotation:'0',flipH:false,flipV:false,
  speed:'1',gain:'100',crf:'23',encoderSpeed:'medium',capture:'0',gifWidth:'480',gifFps:'10',extra:'',
};
const rates = {ultrafast:'realtime',medium:'good',slow:'best'};
const choices = (value, list) => {
  if (!list.includes(value)) throw new Error('请选择有效的处理参数。');
  return value;
};
function numeric(value,min,max) {
  const result=Number(value);
  if (value === '' || !Number.isFinite(result) || result<min || result>max) throw new Error('处理参数超出有效范围。');
  return result;
}

export function buildPipeline({ enabled, mode, ext, values, duration }) {
  if (!modes[mode]?.formats.includes(ext)) throw new Error('请选择适合当前内容的输出格式。');
  const active = (name) => enabled.includes(name);
  const input = [], output = [], vf = [], af = [];
  const speed = active('speed') && mode !== 'frame' ? +choices(values.speed,['0.5','0.75','1','1.25','1.5','2']) : 1;
  let start = 0, stop = null;
  if (active('trim')) {
    toolArgs('trim',values,ext,duration); // Shared time validation.
    start = Number(values.start || 0);
    stop = values.end === '' ? null : Number(values.end);
  }
  if (mode === 'frame') {
    const last = stop ?? duration;
    const frame = numeric(values.capture,0,last ? Math.max(0,last-start-.001) : Number.MAX_SAFE_INTEGER);
    start += frame;
    output.push('-frames:v','1','-update','1');
    // This WASM core's optimized MJPEG Huffman path can trap on normal frames.
    if (ext === 'jpg') output.push('-c:v','mjpeg','-huffman','default','-q:v','2');
  } else if (stop !== null) {
    output.push('-t',String((stop-start)/speed));
  }
  if (start) input.push('-ss',String(start));
  // Stop feeding the GIF palette filter at the trim boundary. An output-only
  // limit still makes palettegen scan and buffer the unselected tail.
  if (mode === 'gif' && stop !== null) input.push('-t',String(stop-start));
  const plannedEnd = Number.isFinite(duration) && duration > 0
    ? Math.min(stop ?? duration,duration) : stop;
  const outputDuration = mode !== 'frame' && plannedEnd > start ? (plannedEnd-start)/speed : null;

  if (mode !== 'audio') {
    output.push('-map','0:v:0');
    if (active('geometry')) {
      vf.push(...({0:[],90:['transpose=1'],180:['hflip','vflip'],270:['transpose=2']}[choices(values.rotation,['0','90','180','270'])]));
      if (values.flipH) vf.push('hflip');
      if (values.flipV) vf.push('vflip');
    }
    if (active('resize')) vf.push('scale=-2:' + choices(values.height,['360','480','720','1080','1440','2160']));
    if (speed !== 1) vf.push('setpts=(PTS-STARTPTS)/' + speed);
    if (mode === 'gif') {
      const fps=choices(values.gifFps,['8','10','15','20']), width=choices(values.gifWidth,['240','360','480','720']);
      vf.push(`fps=${fps},scale='min(iw,${width})':-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse`);
    }
    if (vf.length) output.push('-vf',vf.join(','));
  }
  if (mode === 'video') {
    const crf=active('encoding') ? choices(values.crf,['18','23','28']) : defaults.crf;
    const enc=active('encoding') ? choices(values.encoderSpeed,['ultrafast','medium','slow']) : defaults.encoderSpeed;
    if (ext === 'webm') {
      // VP9 and Opus can trap in the pinned single-thread WASM build.
      output.push('-c:v','libvpx','-pix_fmt','yuv420p','-b:v','2M','-crf',crf,
        '-deadline',rates[enc],'-cpu-used',enc==='ultrafast'?'4':enc==='medium'?'2':'0');
    } else if (active('encoding')) {
      output.push('-c:v','libx264','-pix_fmt','yuv420p','-crf',crf,'-preset',enc);
    }
  }
  if (mode === 'audio') output.push(...toolArgs('audio',values,ext,duration).output);
  else if (mode === 'video' && !active('mute')) {
    output.push('-map','0:a?');
    if (ext === 'webm') output.push('-c:a','libvorbis');
  } else output.push('-an');
  if (mode === 'audio' || (mode === 'video' && !active('mute'))) {
    if (speed !== 1) af.push('atempo=' + speed);
    if (active('volume')) af.push('volume=' + numeric(values.gain,0,400)/100);
    if (af.length) output.push('-af',af.join(','));
  }
  if (active('advanced')) {
    const extra = extraOptions(values.extra ?? '',mode,ext,mode==='video' && active('mute'));
    const overridden = new Set(extra.filter((_,i)=>i%2===0));
    const remaining = [];
    for(let i=0;i<output.length;i++) {
      if (overridden.has(output[i])) i++;
      else remaining.push(output[i]);
    }
    return {input,output:[...remaining,...extra],outputDuration};
  }
  return {input,output,outputDuration};
}
