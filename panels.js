import { h, useEffect, useRef, useState } from 'https://lsong.org/scripts/react/index.js';
import { formatFileSize } from './media.js?v=workbench';
import { Timeline, timecode } from './timeline.js';
import { fieldsFor } from './presets.js?v=tools';
import { Recorder } from './recorder.js';

const labels = { input: '01 · 输入', process: '02 · 编辑', output: '03 · 输出' };

function Panel({ id, actions, children }) {
  return h('section', { className: 'panel', id: 'panel-' + id, 'aria-labelledby': id + '-title' },
    h('div', { className: 'panel-head' }, h('h2', { id: id + '-title' }, labels[id]), actions),
    h('div', { className: 'panel-body' }, children));
}

function fileKind(file) {
  for (const kind of ['video','audio','image'])
    if (file.type.startsWith(kind + '/')) return kind === 'image' ? 'img' : kind;
  return previewKind(file.name.split('.').pop()?.toLowerCase());
}

export function SourcePanel({ file, selectFile, chooseFile, running, openDialog, metadata }) {
  const [drag, setDrag] = useState(false);
  return h(Panel, { id: 'input' },
    h('div', { className: 'source-drop' + (drag ? ' dragging' : ''),
      onDragOver: (event) => {
        if (!Array.from(event.dataTransfer.types).includes('Files')) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = running ? 'none' : 'copy';
        if (!running) setDrag(true);
      },
      onDragLeave: (event) => { if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDrag(false); },
      onDrop: (event) => { event.preventDefault(); setDrag(false); if (!running) selectFile(event.dataTransfer.files[0]); } },
      h('div', { className: 'source-actions' },
        h('button', { className: 'quiet', type: 'button', disabled: running, onClick: chooseFile }, file ? '更换文件' : '选择文件'),
        h('button', { className: 'quiet', type: 'button', disabled: running, onClick: () => openDialog('record') }, '录音')),
      h('p', { className: 'source-hint muted' }, drag ? '松开以导入' : '也可以将文件拖到这里')),
    file && h('div', { className: 'source-info' },
      h('strong', { title: file.name }, file.name),
      h('small', null, [formatFileSize(file.size), metadata?.width ? `${metadata.width} × ${metadata.height}` : '',
        metadata?.duration ? timecode(metadata.duration, true) : ''].filter(Boolean).join(' · '))));
}

function StageMedia({ preview, player, onTime, onPause }) {
  const [failed, setFailed] = useState(false);
  const { kind, url } = preview;
  if (!kind || failed) return h('p', { className: 'unavailable-preview' }, '浏览器无法预览此格式，仍可编辑或导出。');
  return h(kind, { ref: player, className: 'stage-media', src: url, controls: kind !== 'img', playsInline: kind === 'video',
    preload: kind === 'video' ? 'auto' : kind === 'audio' ? 'metadata' : undefined, alt: kind === 'img' ? preview.name : undefined,
    onLoadedMetadata: onTime, onTimeUpdate: onTime, onSeeked: onTime, onPause, onEnded: onPause,
    onError: () => setFailed(true) });
}

const select = (label, value, options, onChange, disabled) =>
  h('select', { 'aria-label': label, value, disabled, onChange: (e) => onChange(e.currentTarget.value) },
    ...options.map(([id, text]) => h('option', { key: id, value: id }, text)));

export function EditorPanel({ file, result, screenshots, loadingThumbs, operation, changeOperation, settings, changeSetting, metadata,
  outputExt, preset, applyPreset, presets, running }) {
  const [input,setInput] = useState(null);
  const [view,setView] = useState('input');
  const [current,setCurrent] = useState(0);
  const [playingSelection,setPlayingSelection] = useState(false);
  const player = useRef(null);
  const selectionEnd = useRef(null);
  const pendingSeek = useRef(null);
  const showingResult = view === 'result' && !!result;
  const preview = showingResult ? { ...result, kind: previewKind(result.ext) } : input?.file === file ? input : null;
  const duration = metadata?.duration || 0;
  const limit = duration ? Math.ceil(duration * 100)/100 : 0;
  const start = Number(settings.start || 0);
  const actualEnd = settings.end === '' ? duration : Number(settings.end);
  const end = Math.max(0, Math.min(limit, actualEnd));
  const valid = Number.isFinite(start) && start >= 0 && start < duration && end > start && actualEnd <= limit;

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setInput({ file, url, kind: fileKind(file), name: file.name });
    pendingSeek.current = null; setView('input'); setCurrent(0);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  useEffect(() => {
    selectionEnd.current = null; setPlayingSelection(false);
    setView(result ? 'result' : 'input');
  }, [result?.url]);
  useEffect(() => {
    if (selectionEnd.current !== null) player.current?.pause?.();
    selectionEnd.current = null; setPlayingSelection(false);
  }, [operation]);

  useEffect(() => {
    if (!playingSelection) return;
    let frame;
    const tick = () => {
      const el = player.current;
      if (!el || selectionEnd.current === null) return;
      if (el.currentTime >= selectionEnd.current) {
        const finish = selectionEnd.current;
        selectionEnd.current = null;
        el.pause();
        el.currentTime = finish;
        setCurrent(finish);
        setPlayingSelection(false);
      } else {
        frame = requestAnimationFrame(tick);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playingSelection]);

  function setClock(event) {
    const el = event.currentTarget;
    if (!showingResult && pendingSeek.current !== null && el.readyState >= 1) {
      const time = pendingSeek.current;
      pendingSeek.current = null;
      el.currentTime = time;
    }
    if (!showingResult) setCurrent(el.currentTime || 0);
    if (selectionEnd.current !== null && el.currentTime >= selectionEnd.current) {
      const finish = selectionEnd.current;
      selectionEnd.current = null;
      el.pause();
      el.currentTime = finish;
      setPlayingSelection(false);
    }
  }
  function seek(time) {
    if (!duration) return;
    const target = Math.min(duration, Math.max(0, time));
    selectionEnd.current = null; setPlayingSelection(false); setCurrent(target);
    if (showingResult || !player.current || player.current.readyState < 1) {
      pendingSeek.current = target;
      setView('input');
    } else if (player.current.pause) {
      player.current.pause(); player.current.currentTime = target;
    }
  }
  function boundary(key, value) {
    const gap = Math.min(.01,duration);
    const bounded = key === 'start' ? Math.min(Math.max(0,value),Math.max(0,end-gap))
      : Math.min(limit,Math.max(Math.min(limit,start+gap),value));
    const rounded = Number(bounded.toFixed(2));
    changeSetting(key, String(rounded)); seek(rounded);
  }
  function playSelection() {
    const el = player.current;
    if (!valid || showingResult || !el?.play) return;
    if (playingSelection) { el.pause(); return; }
    selectionEnd.current = Math.min(duration,end);
    el.currentTime = start;
    setPlayingSelection(true);
    el.play().catch(() => { selectionEnd.current = null; setPlayingSelection(false); });
  }
  const timeField = (key,label) => h('label', { className: 'time-field' }, h('span', null,label),
    h('input', { type: 'number', min: 0, max: limit || undefined, step: '0.01', inputMode: 'decimal',
      disabled: running, value: settings[key], placeholder: key === 'end' ? limit ? String(limit) : '结尾' : '0',
      onInput: (event) => changeSetting(key,event.currentTarget.value),
      onBlur: (event) => { if (event.currentTarget.value !== '' && event.currentTarget.validity.valid) seek(Number(event.currentTarget.value)); } }));
  const tools = [['trim','裁切'],['resize','分辨率'],['audio','提取音频'],
    ...presets.filter(({id}) => !['extract-audio','trim-video'].includes(id)).map(({id,label}) => [id,label])];
  const active = operation === 'more' ? preset.id : operation;
  return h(Panel, { id: 'process', actions: file && h('div', { className: 'stage-actions', role: 'group', 'aria-label': '预览来源' },
      h('button', { className: 'quiet', type: 'button', 'aria-pressed': !showingResult, onClick: () => setView('input') }, '原文件'),
      h('button', { className: 'quiet', type: 'button', 'aria-pressed': showingResult, disabled: !result, onClick: () => setView('result') }, '导出结果')) },
    h('div', { className:'tool-tabs', role:'group', 'aria-label':'处理工具（可横向滚动）' },
      ...tools.map(([id,label]) => h('button', { key:id, type:'button', disabled:running, 'aria-pressed':active===id,
        onClick: () => {
          const presetTool = presets.find((p) => p.id === id);
          if (presetTool) { if (active !== id) { changeOperation('more'); applyPreset(presetTool); } }
          else changeOperation(id);
        } }, label))),
    h('div', { className: 'preview-stage' + (file ? ' loaded' : '') },
      !file ? h('p', { className:'stage-hint' }, '导入媒体后，在这里预览编辑内容')
        : preview && h(StageMedia, { key:preview.url, preview, player, onTime:setClock,
          onPause: () => { selectionEnd.current = null; setPlayingSelection(false); } })),
    operation === 'trim' && h('div', { className: 'tool-settings trim-controls' },
      duration > 0 && h('div', { className: 'timeline-heading' },
        h('button', { type:'button', className: 'quiet', disabled: !valid || showingResult || running, onClick:playSelection },
          playingSelection ? '暂停' : '预览选段'),
        h('span', { className:'timeline-clock' }, `${timecode(current,true)} / ${timecode(duration,true)}`)),
      duration > 0 && h(Timeline, { duration:limit, start: Math.max(0,Math.min(end,start)), end, current,
        screenshots, disabled: running, onBoundary:boundary, onSeek:seek }),
      file && !duration && h('p', { className:'muted' }, '无法读取时长时，可直接输入起止秒数。'),
      duration > 0 && loadingThumbs && h('span', { className:'sr-only', role:'status' }, '正在生成时间线缩略图…'),
      h('div', { className:'control-row' }, timeField('start','开始（秒）'),timeField('end','结束（秒）'),
        duration > 0 && h('small',{className:'selection-duration'},valid ? `选中 ${timecode(end-start,true)}` : '请检查起止点'))),
    operation === 'resize' && h('label', { className: 'field tool-settings' }, h('span', null, '目标高度 · 保持原比例'),
      select('目标高度', settings.height, [360,480,720,1080,1440,2160].map((n) => [n, n + 'p']), (v) => changeSetting('height', v), running)),
    operation === 'audio' && (/^(wav|flac)$/.test(outputExt)
      ? h('p', { className: 'muted tool-settings' }, '无损输出，不用设置码率。')
      : h('label', { className: 'field tool-settings' }, h('span', null, '音频码率'),
        select('音频码率', settings.bitrate, [96,128,192,256,320].map((n) => [n, n + ' kbps']), (v) => changeSetting('bitrate', v), running))),
    operation === 'more' && h('div', { className:'tool-settings preset-settings' },
      preset.hint && h('p', { className:'muted' }, preset.hint),
      fieldsFor(preset.id,outputExt).map(({key,label,values,min,max,step}) =>
        h('label', { className:'field', key }, h('span', null,label),
          values ? select(label,settings[key],values,(value) => changeSetting(key,value),running)
            : h('input', { type:'number', inputMode:'decimal', value:settings[key], min,max,step, disabled:running,
              onInput: (event) => changeSetting(key,event.currentTarget.value) }))),
      !fieldsFor(preset.id,outputExt).length && !preset.hint && h('p', { className:'muted' }, '在输出区选择无损音频格式。')));
}

const previewKind = (ext) =>
  /^(mp4|webm|mov)$/.test(ext) ? 'video'
    : /^(mp3|m4a|wav|ogg|aac|flac)$/.test(ext) ? 'audio'
    : /^(jpg|jpeg|png|gif)$/.test(ext) ? 'img' : null;

export function OutputPanel({ outputExt, setOutputExt, outputInfo, running, error, logs, openDialog, filename, setFilename, suggestedName, formats: choices, exportAction }) {
  return h(Panel, { id: 'output', actions: h('span', { className: 'local-pill' }, 'LOCAL') },
    h('div', { className: 'destination' },
      h('label', { className: 'field' }, h('span', null, '文件名'),
        h('input', { 'aria-label': '文件名', type: 'text', value: filename, placeholder: suggestedName, disabled: running,
          maxLength: 120, onInput: (event) => setFilename(event.currentTarget.value) })),
      h('label', { className: 'field' }, h('span', null, '格式'),
        select('输出格式', outputExt, choices.map((format) => [format,format.toUpperCase()]),setOutputExt,running))),
    error && h('p', { className: 'error-note', role: 'alert' }, error),
    (outputInfo || (error && logs.length > 0)) && h('div', { className: 'detail-row' },
      outputInfo && h('div', { className: 'file-name' },
        h('strong', { title: outputInfo.name }, outputInfo.name),
        h('small', { className: 'muted' }, formatFileSize(outputInfo.size))),
      logs.length > 0 && h('button', { type: 'button', className: 'text-button', onClick: () => openDialog('logs') }, '日志')),
    h('div', { className: 'export-action' }, exportAction));
}

export function ParameterDialog({ api, logs, selectFile }) {
  const modal = useRef(null);
  const [view, setView] = useState('about');
  api.current = { open: (next) => { setView(next); modal.current.showModal(); } };
  const titles = { logs: '转换日志', about: '关于 FFmpeg Studio',
    record: '录音' };
  return h('dialog', { ref: modal, 'aria-labelledby': 'dialog-title',
    onClick: (e) => { if (e.target === modal.current) modal.current.close(); },
    onClose: () => { if (!modal.current.open) setView('about'); } },
    h('article', { className: 'dialog-frame' },
      h('header', null, h('h2', { id: 'dialog-title' }, titles[view]),
        h('button', { className: 'icon-button', type: 'button', 'aria-label': '关闭', onClick: () => modal.current.close() }, '×')),
      h('div', { className: 'dialog-body' },
        view === 'record' && h(Recorder, { useRecording: (file) => { selectFile(file); modal.current.close(); } }),
        view === 'logs' && h('pre', null, logs.join('\n')),
        view === 'about' && h('div', { className: 'about' },
          h('p', null, '音视频文件在浏览器内转换，不会上传。首次使用需要下载转换引擎。'),
          h('p', null, 'iPhone / iPad：在 Safari 的分享菜单选择「添加到主屏幕」。桌面浏览器：通过地址栏或浏览器菜单安装。'),
          h('p', null, '本工具使用 ', h('a', { href: 'https://ffmpegwasm.netlify.app/', target: '_blank', rel: 'noreferrer' }, 'ffmpeg.wasm'),
            '。', h('a', { href: 'https://www.ffmpeg.org/legal.html', target: '_blank', rel: 'noreferrer' }, 'FFmpeg 许可与商标说明'))))));
}
