export const presets = [
  { id: 'transcode-video', label: '视频转码', ext: 'mp4' },
  { id: 'compress-audio', label: '音频压缩', ext: 'mp3' },
  { id: 'audio-convert', label: '音频转换', ext: 'mp3' },
  { id: 'mute-video', label: '静音', ext: 'mp4', hint: '移除视频中的音轨。' },
  { id: 'volume-adjust', label: '音量', ext: 'mp4' },
  { id: 'rotate-90', label: '旋转', ext: 'mp4' },
  { id: 'flip-h', label: '水平翻转', ext: 'mp4', hint: '左右镜像画面。' },
  { id: 'flip-v', label: '垂直翻转', ext: 'mp4', hint: '上下镜像画面。' },
  { id: 'speed-2x', label: '变速', ext: 'mp4' },
  { id: 'thumbnail', label: '提取封面', ext: 'jpg' },
  { id: 'gif-optimize', label: 'GIF 优化', ext: 'gif' },
];

const choices = (key, label, values, format = String) => ({key,label,values:values.map((value) => [String(value),format(value)])});
const bitrate = choices('bitrate','音频码率',[96,128,192,256,320],(n) => n + ' kbps');
export function fieldsFor(id, format) {
  switch (id) {
    case 'transcode-video': return [
      choices('crf','画质',[18,23,28],(n) => ({18:'高',23:'均衡',28:'较小'})[n]),
      choices('encoderSpeed','编码速度',['ultrafast','medium','slow'],(n) => ({ultrafast:'快',medium:'标准',slow:'慢'})[n]),
    ];
    case 'compress-audio':
    case 'audio-convert': return ['wav','flac'].includes(format) ? [] : [bitrate];
    case 'volume-adjust': return [{key:'gain',label:'音量（%）',min:0,max:400,step:1}];
    case 'rotate-90': return [choices('rotation','顺时针旋转',[90,180,270],(n) => n + '°')];
    case 'speed-2x': return [choices('speed','播放倍速',[.5,.75,1,1.25,1.5,2],(n) => n + '×')];
    case 'thumbnail': return [{key:'capture',label:'取帧时间（秒）',min:0,step:.01}];
    case 'gif-optimize': return [choices('gifWidth','最大宽度',[240,360,480,720],(n) => n + ' px'),
      choices('gifFps','帧率',[8,10,15,20],(n) => n + ' fps')];
    default: return [];
  }
}

export const presetDefaults = { crf:'23', encoderSpeed:'medium', gain:'150', rotation:'90',
  speed:'2', capture:'0', gifWidth:'480', gifFps:'10' };
