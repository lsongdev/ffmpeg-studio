import { h, useEffect, useRef, useState } from 'https://lsong.org/scripts/react/index.js';

const release = (stream) => stream?.getTracks().forEach((track) => track.stop());
const types = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'];
const extOf = (type) => type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : type.includes('wav') ? 'wav' : 'webm';
const clock = (seconds) => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

export function Recorder({ useRecording }) {
  const [state, setState] = useState('idle');
  const [time, setTime] = useState(0);
  const [clip, setClip] = useState(null);
  const [message, setMessage] = useState('');
  const session = useRef(null);
  useEffect(() => () => {
    const active = session.current;
    session.current = null;
    if (active?.recorder?.state === 'recording') active.recorder.stop();
    release(active?.stream);
  }, []);
  useEffect(() => () => { if (clip) URL.revokeObjectURL(clip.url); }, [clip]);
  useEffect(() => {
    if (state !== 'recording') return;
    const start = performance.now();
    const timer = setInterval(() => setTime(Math.floor((performance.now() - start) / 1000)), 250);
    return () => clearInterval(timer);
  }, [state]);

  async function start() {
    if (session.current) return;
    setMessage(''); setClip(null); setTime(0);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMessage('当前浏览器不支持录音。可以改用「选择文件」导入已有录音。');
      return;
    }
    setState('pending');
    const active = { stream: null, recorder: null };
    session.current = active;
    try {
      active.stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      if (session.current !== active) { release(active.stream); return; }
      const mime = types.find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = active.recorder = new MediaRecorder(active.stream, mime ? { mimeType: mime } : {});
      const chunks = [];
      recorder.ondataavailable = ({ data }) => {
        if (session.current === active && data.size) chunks.push(data);
      };
      recorder.onstop = () => {
        release(active.stream);
        if (session.current !== active) return;
        session.current = null;
        const type = chunks[0]?.type || recorder.mimeType || mime || 'audio/webm';
        if (!chunks.length) {
          setMessage('没有录到声音，请再试一次。'); setState('idle'); return;
        }
        const file = new File(chunks, `录音-${new Date().toISOString().slice(11, 19).replaceAll(':', '')}.${extOf(type)}`, { type });
        setClip({ file, url: URL.createObjectURL(file) });
        setState('review');
      };
      recorder.onerror = () => {
        release(active.stream);
        if (session.current !== active) return;
        session.current = null; setState('idle'); setMessage('录音意外中断，请再试一次。');
      };
      recorder.start();
      setState('recording');
    } catch (error) {
      release(active.stream);
      if (session.current !== active) return;
      session.current = null;
      setState('idle');
      setMessage(error.name === 'NotAllowedError' ? '未获麦克风权限，请检查浏览器设置。'
        : '无法打开麦克风，请检查设备是否可用。');
    }
  }

  function stop() {
    const active = session.current;
    if (active?.recorder?.state !== 'recording') return;
    setState('stopping');
    active.recorder.stop();
    release(active.stream);
  }

  return h('div', { className: 'recorder' },
    h('p', { className: 'muted' }, '只在你点「开始录音」后使用麦克风，录音保存在本机。'),
    message && h('p', { role: 'alert', className: 'error-note' }, message),
    state === 'pending' && h('p', { role: 'status' }, '等待麦克风权限…'),
    state === 'recording' && h('p', { className: 'recording-clock', 'aria-label': '录音时间' }, clock(time)),
    clip && h('audio', { className: 'media-preview', controls: true, src: clip.url }),
    h('div', { className: 'control-row' },
      state === 'recording' && h('button', { className: 'primary', type: 'button', onClick: stop }, '停止录音'),
      state === 'stopping' && h('span', { role: 'status' }, '正在保存录音…'),
      ['idle','review'].includes(state) && h('button', { className: clip ? 'quiet' : 'primary', type: 'button', onClick: start },
        clip ? '重新录音' : '开始录音'),
      clip && h('button', { className: 'primary', type: 'button', onClick: () => useRecording(clip.file) }, '使用这段录音')));
}
