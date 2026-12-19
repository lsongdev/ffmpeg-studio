import { parseArgs } from './command.js';

const allowed = {
  '-crf': {modes:['video'], validate:(v)=>/^\d{1,2}$/.test(v)&&+v<=51},
  '-preset': {formats:['mp4','mov','mkv'], validate:(v)=>/^(ultrafast|superfast|veryfast|faster|fast|medium|slow|slower|veryslow)$/.test(v)},
  '-movflags': {formats:['mp4','mov','m4a'], validate:(v)=>v==='+faststart'},
  '-b:v': {modes:['video'], validate:(v)=>/^(?:[1-9]\d{0,4}k|[1-9]\d?M)$/.test(v)},
  '-b:a': {modes:['video','audio'], validate:(v)=>/^[1-9]\d{1,2}k$/.test(v)},
  '-ar': {modes:['video','audio'], validate:(v)=>['22050','24000','32000','44100','48000','96000'].includes(v)},
  '-ac': {modes:['video','audio'], validate:(v)=>['1','2'].includes(v)},
  '-r': {modes:['video'], validate:(v)=>/^(23\.976|29\.97|59\.94|[1-9]\d?)$/.test(v)&&+v<=60},
};
export const extraExample = (mode) => mode === 'audio' ? '-ar 48000 -ac 2' : '-crf 20 -r 30';

export function extraOptions(text, mode, ext, mute) {
  if (text.length>320) throw new Error('高级参数太长。');
  const args=parseArgs(text);
  if (args.length%2) throw new Error('高级参数请按「参数 值」成对填写。');
  const out=new Map();
  for(let i=0;i<args.length;i+=2){
    const [key,value]=[args[i],args[i+1]];
    const spec=Object.hasOwn(allowed,key) ? allowed[key] : null;
    if (!spec) throw new Error(`高级参数不支持 ${key}。`);
    if ((spec.modes&&!spec.modes.includes(mode)) || (spec.formats&&!spec.formats.includes(ext))
      || (mute&&['-b:a','-ar','-ac'].includes(key))
      || (['wav','flac'].includes(ext)&&key==='-b:a'))
      throw new Error(`高级参数 ${key} 与当前输出设置不兼容。`);
    if (!spec.validate(value)) throw new Error(`高级参数 ${key} 的值无效。`);
    out.set(key,value);
  }
  return [...out].flat();
}
