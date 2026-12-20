import { h, useEffect, useRef, useState } from 'https://lsong.org/scripts/react/index.js';
import { formatFileSize } from './media.js?v=workbench';
import { Timeline, timecode } from './timeline.js';
import { groups, modes } from './pipeline.js?v=geometry';
import { extraExample } from './extra-options.js';
import { Recorder } from './recorder.js';

const labels = { input: '输入', process: '编辑', output: '输出' };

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

export function SourcePanel({ entries, activeId, addFiles, activateFile, forgetFile, chooseFile, running, record, metadata }) {
  const [drag, setDrag] = useState(false);
  const list = useRef(null);
  useEffect(() => {
    const ul = list.current;
    const row = ul?.querySelector('[aria-pressed="true"]')?.closest('li');
    if (!row) return;
    const scroll = ul.scrollHeight > ul.clientHeight ? ul : ul.closest('.panel-body');
    if (!scroll) return;
    const region = scroll.getBoundingClientRect();
    const item = row.getBoundingClientRect();
    if (item.bottom > region.bottom) scroll.scrollTop += item.bottom-region.bottom;
    else if (item.top < region.top) scroll.scrollTop -= region.top-item.top;
  }, [activeId]);
  return h(Panel, { id: 'input', actions: h('div',{className:'header-actions source-header-actions'},
      h('button',{className:'quiet source-record',type:'button',disabled:running,onClick:record},'录音'),
      h('button',{className:'quiet',type:'button',disabled:running,onClick:chooseFile},'选择文件')) },
    h('div', { className: 'source-drop' + (drag ? ' dragging' : ''),
      onDragOver: (event) => {
        if (!Array.from(event.dataTransfer.types).includes('Files')) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = running ? 'none' : 'copy';
        if (!running) setDrag(true);
      },
      onDragLeave: (event) => { if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDrag(false); },
      onDrop: (event) => { event.preventDefault(); setDrag(false); if (!running) addFiles(event.dataTransfer.files); } },
      h('p',null,drag ? '松开以导入' : '将文件拖到这里'),
      h('small',{className:'muted'},'可一次拖入多个文件')),
    entries.length > 0 && h('ul',{ref:list,className:'source-list','aria-label':'输入文件列表'},
      ...entries.map(({id,file}) => h('li',{className:'source-row',key:id},
        h('button',{className:'source-entry',type:'button',disabled:running,'aria-pressed':id===activeId,
          onClick:()=>activateFile(id),title:file.name},
          h('strong',null,file.name),
          h('small',null,[formatFileSize(file.size),id===activeId && metadata?.duration ? timecode(metadata.duration,true):''].filter(Boolean).join(' · '))),
        h('button',{className:'source-remove quiet',type:'button',disabled:running,'aria-label':'从列表移除 ' + file.name,
          onClick:()=>forgetFile(id)},'×')))));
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

export function EditorPanel({ file, result, screenshots, loadingThumbs, enabled, toggleTool, mode, settings, changeSetting, metadata, acceptMetadata, running }) {
  const [input,setInput] = useState(null);
  const [view,setView] = useState('input');
  const [current,setCurrent] = useState(0);
  const [playingSelection,setPlayingSelection] = useState(false);
  const player = useRef(null);
  const trimEnabled = enabled.includes('trim');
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
  }, [mode,trimEnabled]);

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
    if (event.type === 'loadedmetadata' && !showingResult)
      acceptMetadata(el.duration,el.videoWidth,el.videoHeight);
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
      value: settings[key], placeholder: key === 'end' ? limit ? String(limit) : '结尾' : '0',
      onInput: (event) => changeSetting(key,event.currentTarget.value),
      onBlur: (event) => { if (event.currentTarget.value !== '' && event.currentTarget.validity.valid) seek(Number(event.currentTarget.value)); } }));
  const field = (key,label,values) => h('label', { className:'field' }, h('span',null,label),
    select(label,settings[key],values,(v) => changeSetting(key,v)));
  const mirror = (key,label) => h('label',{className:'mirror-switch'},
    h('span',null,label),
    h('input',{className:'switch',type:'checkbox',role:'switch',checked:settings[key],
      onChange:(e) => changeSetting(key,e.currentTarget.checked)}));

  const renderTool = (id) => {
    switch(id) {
      case 'trim': return h('div', { className: 'trim-controls' },
        duration > 0 && h('div', { className: 'timeline-heading' },
          h('button', { type:'button', className: 'quiet', disabled: !valid || showingResult, onClick:playSelection },
            playingSelection ? '暂停' : '预览选段'),
          h('span', { className:'timeline-clock' }, `${timecode(current,true)} / ${timecode(duration,true)}`)),
        duration > 0 && h(Timeline, { duration:limit, start:Math.max(0,Math.min(end,start)), end, current, screenshots,
          disabled:running || !trimEnabled,onBoundary:boundary,onSeek:seek }),
        !duration && h('div',{className:'timeline timeline-unavailable'},
          h('div',{className:'timeline-strip'},h('span',null,
            !file ? '导入音视频后，可拖动时间线裁切' : fileKind(file)==='img' ? '图片没有可裁切的时长' : loadingThumbs ? '正在读取媒体时长…' : '暂无时长，可直接输入起止秒数'))),
        duration > 0 && loadingThumbs && h('span',{className:'sr-only',role:'status'},'正在生成时间线缩略图…'),
        h('div',{className:'control-row'},timeField('start','开始（秒）'),timeField('end','结束（秒）'),
          duration > 0 && h('small',{className:'selection-duration'},valid ? `选中 ${timecode(end-start,true)}` : '请检查起止点')));
      case 'resize': return field('height','目标高度 · 保持原比例',[360,480,720,1080,1440,2160].map((n) => [n,n+'p']));
      case 'geometry': return h('div',{className:'geometry-settings'},
        h('div',{className:'field'},
          h('span',{id:'rotation-label'},'顺时针旋转'),
          h('div',{className:'segmented rotation-choices',role:'radiogroup','aria-labelledby':'rotation-label'},
            ...[0,90,180,270].map((angle) => h('label',{key:angle},
              h('input',{type:'radio',name:'rotation',value:String(angle),checked:settings.rotation===String(angle),
                onChange:()=>changeSetting('rotation',String(angle))}),
              h('span',null,angle+'°'))))),
        h('div',{className:'mirror-controls'},
          mirror('flipH','左右镜像'),mirror('flipV','上下镜像')),
        h('p',{className:'muted'},'先旋转，再按旋转后画面的左右、上下方向镜像。两个开关可同时打开。'));
      case 'speed': return field('speed','播放倍速',[.5,.75,1,1.25,1.5,2].map((n) => [n,n+'×']));
      case 'volume': return h('div',{className:'volume-settings'},
        h('div',{className:'volume-heading'},
          h('label',{htmlFor:'volume-slider'},'音量'),
          h('output',{htmlFor:'volume-slider','aria-hidden':'true'},settings.gain+'%')),
        h('input',{id:'volume-slider',type:'range',min:0,max:400,step:1,
          value:settings.gain,'aria-valuetext':settings.gain+'%',
          onInput:(e)=>changeSetting('gain',e.currentTarget.value)}),
        h('div',{className:'volume-scale'},h('span',null,'0%'),
          h('button',{type:'button',className:'text-button volume-reset',onClick:()=>changeSetting('gain','100')},'恢复原声 100%'),
          h('span',null,'400%')));
      case 'mute': return h('p',{className:'muted'},'勾选后导出的视频不包含音轨。');
      case 'encoding': return h('div',{className:'inline-settings'},
        field('crf','画质',[['18','高'],['23','均衡'],['28','较小']]),
        field('encoderSpeed','编码速度',[['ultrafast','快'],['medium','标准'],['slow','慢']]));
    }
  };
  return h(Panel, { id: 'process', actions: file && h('div', { className: 'stage-actions', role: 'group', 'aria-label': '预览来源' },
      h('button', { className: 'quiet', type: 'button', 'aria-pressed': !showingResult, onClick: () => setView('input') }, '原文件'),
      h('button', { className: 'quiet', type: 'button', 'aria-pressed': showingResult, disabled: !result, onClick: () => setView('result') }, '导出结果')) },
    h('div', { className: 'preview-stage' + (file ? ' loaded' : '') },
      !file ? h('p', { className:'stage-hint' }, '导入媒体后，在这里预览编辑内容')
        : preview && h(StageMedia, { key:preview.url, preview, player, onTime:setClock,
          onPause: () => { selectionEnd.current = null; setPlayingSelection(false); } })),
    h('section', { className:'tools-list', 'aria-label':'可叠加的处理工具', tabIndex:0 },
      h('div', {className:'tool-list-title'}, h('span',null,'处理工具'),
        h('span',{className:'muted'},`已启用 ${groups.filter((g) => g.modes.includes(mode) && enabled.includes(g.id) && !(g.id==='volume'&&mode==='video'&&enabled.includes('mute'))).length}`)),
      ...groups.filter((group) => group.modes.includes(mode)).map(({id,label,tag}) => {
        const selected = enabled.includes(id);
        const muted = id === 'volume' && mode === 'video' && enabled.includes('mute');
        return h('div',{className:'operation-row',key:id},
          h('details',{ref:(node)=>{ if (node && !node.dataset.ready) { node.dataset.ready='yes'; node.open=id==='trim'; } }},
            h('summary',null,h('span',null,label),h('small',null,tag)),
            h('fieldset',{className:'tool-settings',disabled:running || !selected || muted},
              muted ? h('p',{className:'muted'},'已移除音轨，音量不会应用。') : renderTool(id))),
          h('label',{className:'enable-tool'},
            h('input',{type:'checkbox','aria-label':'启用' + label,checked:selected,disabled:running || muted,
              onChange:()=>toggleTool(id)})));
      })));
}

const previewKind = (ext) =>
  /^(mp4|webm|mov)$/.test(ext) ? 'video'
    : /^(mp3|m4a|wav|ogg|aac|flac)$/.test(ext) ? 'audio'
    : /^(jpg|jpeg|png|gif)$/.test(ext) ? 'img' : null;

export function OutputPanel({ outputExt, setOutputExt, outputInfo, running, error, filename, setFilename, suggestedName, formats: choices, mode, changeMode, changeSetting, settings, exportAction, advanced, toggleAdvanced }) {
  const field = (key,label,values) => h('label',{className:'field'},h('span',null,label),
    select(label,settings[key],values,(v)=>changeSetting(key,v),running));
  return h(Panel, { id: 'output', actions: h('span', { className: 'local-pill' }, 'LOCAL') },
    h('div', { className:'output-modes', role:'group', 'aria-label':'导出内容' },
      ...Object.entries(modes).map(([id,{label}]) => h('button',{className:'quiet',type:'button',key:id,
        disabled:running,'aria-pressed':mode===id,onClick:()=>changeMode(id)},label))),
    h('div', { className: 'destination' },
      h('label', { className: 'field' }, h('span', null, '文件名'),
        h('input', { 'aria-label': '文件名', type: 'text', value: filename, placeholder: suggestedName, disabled: running,
          maxLength: 120, onInput: (event) => setFilename(event.currentTarget.value) })),
      h('label', { className: 'field' }, h('span', null, '格式'),
        select('输出格式', outputExt, choices.map((format) => [format,format.toUpperCase()]),setOutputExt,running))),
    mode === 'audio' && !['wav','flac'].includes(outputExt) &&
      field('bitrate','音频码率',[96,128,192,256,320].map((n)=>[n,n+' kbps'])),
    mode === 'frame' && h('label',{className:'field'},h('span',null,'取帧时间 · 从选段开头算（秒）'),
      h('input',{type:'number',inputMode:'decimal',min:0,step:'.01',value:settings.capture,disabled:running,
        onInput:(e)=>changeSetting('capture',e.currentTarget.value)})),
    mode === 'gif' && h('div',{className:'inline-settings'},
      field('gifWidth','最大宽度',[240,360,480,720].map((n)=>[n,n+' px'])),
      field('gifFps','帧率',[8,10,15,20].map((n)=>[n,n+' fps']))),
    (mode === 'video' || mode === 'audio') && h('details',{className:'output-advanced'},
      h('summary',null,h('span',null,'高级自定义'),advanced && h('small',{className:'muted'},'已启用')),
      h('div',{className:'advanced-settings'},
        h('label',{className:'mirror-switch'},
          h('span',null,'使用自定义导出参数'),
          h('input',{className:'switch',type:'checkbox',role:'switch',checked:advanced,disabled:running,onChange:toggleAdvanced})),
        h('label',{className:'field'},h('span',null,'自定义导出参数'),
          h('textarea',{rows:2,maxLength:320,value:settings.extra,placeholder:extraExample(mode),spellcheck:false,
            autocapitalize:'none',disabled:running || !advanced,onInput:(e)=>changeSetting('extra',e.currentTarget.value)})),
        h('p',{className:'muted'},mode==='audio' ? '支持 -b:a、-ar、-ac；M4A 也支持 -movflags +faststart。'
          : '支持 -crf、-preset、-b:v、-b:a、-r、-ar、-ac、-movflags +faststart（依格式而定）。'))),
    error && h('p', { className: 'error-note', role: 'alert' }, error),
    outputInfo && h('div', { className: 'detail-row' },
      h('div', { className: 'file-name' },
        h('strong', { title: outputInfo.name }, outputInfo.name),
        h('small', { className: 'muted' }, formatFileSize(outputInfo.size)))),
    h('div', { className: 'export-action' }, exportAction));
}

export function LogPanel({ logs, status, percent, failed, busy, engineError }) {
  const body = useRef(null);
  const follow = useRef(true);
  const scrollToEnd = () => {
    if (body.current) body.current.scrollTop = body.current.scrollHeight;
  };
  useEffect(() => { if (follow.current) scrollToEnd(); }, [logs, engineError]);
  return h('details', { id: 'panel-log', className: 'panel log-panel',
    onToggle: (event) => {
      if (event.currentTarget.open) { follow.current = true; scrollToEnd(); }
    } },
    h('summary', { className: 'panel-head log-head' },
      h('span', { className: 'log-title' }, '转换日志'),
      h('span', { className: 'log-status', 'data-failed': failed },
        h('span', { role: 'status', className: 'status-line' },
          h('span', { className: 'status-dot', 'aria-hidden': 'true' }), status),
        (busy || percent !== null) && h('progress', {
          'aria-label': '转换进度', max: 100, value: percent ?? undefined,
        }),
        percent !== null && h('span', { className: 'log-percent' }, percent + '%'))),
    h('div', { ref: body, className: 'log-body', role: 'region', 'aria-label': '详细日志', tabIndex: 0,
      onScroll: (event) => {
        const el = event.currentTarget;
        follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 20;
      } },
      engineError && h('p', { className: 'engine-error', role: 'alert' }, engineError),
      logs.length > 0 ? h('pre', null, logs.join('\n'))
        : !engineError && h('p', { className: 'muted' }, '开始转换后，详细日志会显示在这里。')));
}

export function RecordingDialog({ api, selectFile }) {
  const modal = useRef(null);
  const [open, setOpen] = useState(false);
  api.current = { open: () => { modal.current.showModal(); setOpen(true); } };
  return h('dialog', { ref: modal, 'aria-labelledby': 'dialog-title',
    onClick: (e) => { if (e.target === modal.current) modal.current.close(); },
    onClose: () => { if (!modal.current.open) setOpen(false); } },
    h('article', { className: 'dialog-frame' },
      h('header', null, h('h2', { id: 'dialog-title' }, '录音'),
        h('button', { className: 'icon-button', type: 'button', 'aria-label': '关闭', onClick: () => modal.current.close() }, '×')),
      h('div', { className: 'dialog-body' },
        open && h(Recorder, { useRecording: (file) => { selectFile(file); modal.current.close(); } }))));
}
