import { h, useRef, useState } from 'https://lsong.org/scripts/react/index.js';
import { formatFileSize } from './media.js?v=workbench';
import { tools } from './operations.js';
import { Recorder } from './recorder.js';

const labels = { input: '输入', process: '处理', output: '输出' };

const paths = {
  mic: 'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zm-3 6a6 6 0 0 0 12 0m-6 6v4m-3 0h6',
  input: 'M12 16V4m-4 4 4-4 4 4M5 15v5h14v-5',
  process: 'M4 7h16M4 17h16M9 4v6m6 4v6',
  output: 'M12 4v12m-4-4 4 4 4-4M5 17v3h14v-3',
};
const icon = (name, size = 20) => h('svg', { width: size, height: size, viewBox: '0 0 24 24',
  fill: 'none', stroke: 'currentColor', 'stroke-width': 1.7, 'stroke-linecap': 'round',
  'stroke-linejoin': 'round', 'aria-hidden': 'true' }, h('path', { d: paths[name] }));

function Panel({ id, children }) {
  return h('section', { className: 'panel', id: 'panel-' + id, 'aria-labelledby': id + '-title' },
    h('div', { className: 'panel-head' }, h('span', { className: 'panel-icon' }, icon(id)),
      h('h2', { id: id + '-title' }, labels[id])),
    h('div', { className: 'panel-body' }, children));
}

export function InputPanel({ file, selectFile, screenshots, loadingThumbs, thumbError, running, openDialog, metadata }) {
  const picker = useRef(null);
  const [drag, setDrag] = useState(false);
  return h(Panel, { id: 'input' },
    h('input', { ref: picker, type: 'file',
      hidden: true, disabled: running, onChange: (e) => {
        selectFile(e.currentTarget.files[0]); e.currentTarget.value = '';
      } }),
    h('div', { className: 'input-sources',
      onDragOver: (event) => { event.preventDefault(); if (!running) setDrag(true); },
      onDragLeave: () => setDrag(false),
      onDrop: (event) => { event.preventDefault(); setDrag(false); if (!running) selectFile(event.dataTransfer.files[0]); } },
      h('button', { type: 'button', className: 'source-button' + (drag ? ' dragging' : ''),
        disabled: running, onClick: () => picker.current.click() },
        icon('input', 18), file ? '更换文件' : '选择文件'),
      h('button', { className: 'source-button', type: 'button', disabled: running, onClick: () => openDialog('record') },
        icon('mic', 18), '录音')),
    !file && h('p', { className: 'input-hint muted' }, '导入视频、音频或图片，也可以拖入文件。'),
    file && h('div', { className: 'detail-row' },
      h('div', { className: 'file-name' },
        h('strong', { title: file.name }, file.name),
        h('small', { className: 'muted' }, [formatFileSize(file.size), metadata?.width ? `${metadata.width} × ${metadata.height}` : '', metadata?.duration ? `${metadata.duration.toFixed(1)} 秒` : ''].filter(Boolean).join(' · '))),
      screenshots.length > 0 && h('button', { type: 'button', className: 'text-button', onClick: () => openDialog('input-preview') }, '预览'),
      loadingThumbs && h('small', { className: 'muted', role: 'status' }, '读取预览…')),
    thumbError && h('small', { className: 'muted', role: 'status' }, thumbError));
}

const select = (label, value, options, onChange, disabled) =>
  h('select', { 'aria-label': label, value, disabled, onChange: (e) => onChange(e.currentTarget.value) },
    ...options.map(([id, text]) => h('option', { key: id, value: id }, text)));

function TrimControls({ settings, changeSetting, duration, running }) {
  const limit = Number.isFinite(duration) && duration > 0 ? Math.ceil(duration * 100) / 100 : null;
  const start = Number(settings.start || 0);
  const end = settings.end === '' ? limit : Number(settings.end);
  const percent = (value) => Math.max(0, Math.min(100, value / limit * 100));
  const timeField = (key, label) => h('label', { className: 'time-field' },
    h('span', null, label),
    h('input', { type: 'number', min: 0, max: limit || undefined, step: '0.01', inputMode: 'decimal',
      disabled: running, value: settings[key], placeholder: key === 'end' ? limit ? String(limit) : '结尾' : '0',
      onInput: (e) => changeSetting(key, e.currentTarget.value) }));
  return h('div', { className: 'tool-settings trim-controls' },
    limit !== null && h('div', { className: 'trim-track', style: { '--from': `${percent(start)}%`, '--to': `${percent(end)}%` } },
      ...[['start','裁切起点滑块',start], ['end','裁切终点滑块',end]].map(([key,label,value]) => h('input', {
        key, type: 'range', min: 0, max: limit, step: '0.01', value, disabled: running, 'aria-label': label,
        onInput: (e) => {
          const pos = Number(e.currentTarget.value);
          const bounded = key === 'start' ? Math.min(pos, Math.max(0, end - .01)) : Math.max(pos, Math.min(limit,start + .01));
          e.currentTarget.value = bounded.toFixed(2);
          changeSetting(key, bounded.toFixed(2));
        }
      }))),
    h('div', { className: 'control-row' }, timeField('start', '开始（秒）'), timeField('end', '结束（秒）')));
}

export function ProcessPanel({ operation, changeOperation, settings, changeSetting, metadata, outputExt,
  preset, applyPreset, presets, running, openDialog, commandPreview }) {
  return h(Panel, { id: 'process' },
    h('div', { className: 'tool-tabs', role: 'group', 'aria-label': '处理方式' },
      ...tools.map(([id, label]) => h('button', { key: id, type: 'button', 'aria-pressed': id === operation,
        disabled: running, onClick: () => changeOperation(id) }, label))),
    operation === 'trim' && h(TrimControls, { settings, changeSetting, duration: metadata?.duration, running }),
    operation === 'resize' && h('label', { className: 'field tool-settings' }, h('span', null, '目标高度 · 保持原比例'),
      select('目标高度', settings.height, [360,480,720,1080,1440,2160].map((n) => [n, n + 'p']),
        (v) => changeSetting('height', v), running)),
    operation === 'audio' && (/^(wav|flac)$/.test(outputExt)
      ? h('p', { className: 'muted tool-settings' }, '无损输出，不用设置码率。')
      : h('label', { className: 'field tool-settings' }, h('span', null, '音频码率'),
        select('音频码率', settings.bitrate, [96,128,192,256,320].map((n) => [n, n + ' kbps']),
          (v) => changeSetting('bitrate', v), running))),
    operation === 'more' && h('div', { className: 'control-row tool-settings' },
      h('label', { className: 'field' }, h('span', { className: 'sr-only' }, '转换预设'),
        select('转换预设', preset.id, presets.map(({ id,label }) => [id,label]),
          (id) => applyPreset(presets.find((p) => p.id === id)), running)),
      h('button', { type: 'button', className: 'quiet', onClick: () => openDialog('params') }, '高级参数')),
    operation === 'more' && h('div', { className: 'command-card' }, h('span', { className: 'muted' }, '命令预览'), h('pre', null, commandPreview)));
}

const formats = ['mp4', 'webm', 'mov', 'avi', 'mkv', 'gif', 'mp3', 'm4a', 'wav', 'ogg', 'aac', 'flac', 'jpg', 'png'];
const previewKind = (ext) =>
  /^(mp4|webm|mov)$/.test(ext) ? 'video'
    : /^(mp3|m4a|wav|ogg|aac|flac)$/.test(ext) ? 'audio'
    : /^(jpg|jpeg|png|gif)$/.test(ext) ? 'img' : null;

export function OutputPanel({ outputExt, setOutputExt, outputInfo, running, error, logs, openDialog, filename, setFilename, suggestedName, formats: choices, preset, operation }) {
  return h(Panel, { id: 'output' },
    h('div', { className: 'destination' },
      h('label', { className: 'field' }, h('span', null, '文件名'),
        h('input', { 'aria-label': '文件名', type: 'text', value: filename, placeholder: suggestedName, disabled: running,
          maxLength: 120, onInput: (event) => setFilename(event.currentTarget.value) })),
      h(FormatPicker, { key: operation + preset.id + (choices?.[0] || ''), outputExt, setOutputExt, running, choices })),
    error && h('p', { className: 'error-note', role: 'alert' }, error),
    (outputInfo || (error && logs.length > 0)) && h('div', { className: 'detail-row' },
      outputInfo && h('div', { className: 'file-name' },
        h('strong', { title: outputInfo.name }, outputInfo.name),
        h('small', { className: 'muted' }, formatFileSize(outputInfo.size))),
      outputInfo && previewKind(outputInfo.ext) && h('button', { type: 'button', className: 'text-button', onClick: () => openDialog('output-preview') }, '预览'),
      logs.length > 0 && h('button', { type: 'button', className: 'text-button', onClick: () => openDialog('logs') }, '日志')));
}

function FormatPicker({ outputExt, setOutputExt, running, choices }) {
  const [custom, setCustom] = useState(!choices && !formats.includes(outputExt));
  return h('div', { className: 'format-fields' },
    h('label', { className: 'field' }, h('span', null, '格式'),
      h('select', { 'aria-label': '输出格式', value: custom ? 'custom' : outputExt, disabled: running, onChange: (e) => {
        const choice = e.currentTarget.value;
        setCustom(choice === 'custom');
        setOutputExt(choice === 'custom' ? '' : choice);
      } }, ...(choices || formats).map((format) => h('option', { key: format, value: format }, format.toUpperCase())),
        !choices && h('option', { value: 'custom' }, '自定义'))),
    custom && h('label', { className: 'field custom-format' }, h('span', { className: 'sr-only' }, '文件扩展名'),
      h('input', { value: outputExt, type: 'text', disabled: running, autocapitalize: 'none', spellcheck: false,
        placeholder: '扩展名', onInput: (event) => setOutputExt(event.currentTarget.value) })));
}

function OutputPreview({ output }) {
  const [failed, setFailed] = useState(false);
  const kind = previewKind(output.ext);
  if (failed || !kind) return h('p', null, '浏览器无法预览此文件，仍可保存。');
  return h(kind, { className: 'media-preview', src: output.url,
    controls: kind !== 'img', playsInline: kind === 'video', alt: kind === 'img' ? '转换结果' : undefined,
    onError: () => setFailed(true) });
}

export function ParameterDialog({ api, running, groups, commandPreview, logs, outputInfo, screenshots, selectFile, toggleOpt }) {
  const modal = useRef(null);
  const [view, setView] = useState('about');
  api.current = { open: (next) => { setView(next); modal.current.showModal(); } };
  const titles = { params: '高级参数', logs: '转换日志', about: '关于 FFmpeg Studio',
    'input-preview': '输入视频预览', 'output-preview': '输出文件预览', record: '录音' };
  return h('dialog', { ref: modal, 'aria-labelledby': 'dialog-title',
    onClick: (e) => { if (e.target === modal.current) modal.current.close(); },
    onClose: () => { if (!modal.current.open) setView('about'); } },
    h('article', { className: 'dialog-frame' },
      h('header', null, h('h2', { id: 'dialog-title' }, titles[view]),
        h('button', { className: 'icon-button', type: 'button', 'aria-label': '关闭', onClick: () => modal.current.close() }, '×')),
      h('div', { className: 'dialog-body' },
        view === 'params' && h('fieldset', { disabled: running },
          ...groups.map(({ id, label, value, change, quick }) => h('div', { className: 'param-group', key: id },
            h('label', { className: 'field' }, h('span', null, label), h('input', { value, type: 'text',
              autocapitalize: 'none', spellcheck: false, onInput: (e) => change(e.currentTarget.value) })),
            h('div', { className: 'shortcuts' }, ...quick.map(({ label, value }, i) => h('button', {
              className: 'chip', key: i, type: 'button', onClick: () => change((current) => toggleOpt(current, value)),
            }, label))))), h('pre', null, commandPreview)),
        view === 'record' && h(Recorder, { useRecording: (file) => { selectFile(file); modal.current.close(); } }),
        view === 'input-preview' && h('div', { className: 'thumbnails' },
          ...screenshots.map(({ t, url }, i) => h('div', { key: i }, h('img', { src: url, alt: `第 ${t} 秒` }), h('small', null, `${t}s`)))),
        view === 'output-preview' && outputInfo && h(OutputPreview, { key: outputInfo.url, output: outputInfo }),
        view === 'logs' && h('pre', null, logs.join('\n')),
        view === 'about' && h('div', { className: 'about' },
          h('p', null, '音视频文件在浏览器内转换，不会上传。首次使用需要下载转换引擎。'),
          h('p', null, 'iPhone / iPad：在 Safari 的分享菜单选择「添加到主屏幕」。桌面浏览器：通过地址栏或浏览器菜单安装。'),
          h('p', null, '本工具使用 ', h('a', { href: 'https://ffmpegwasm.netlify.app/', target: '_blank', rel: 'noreferrer' }, 'ffmpeg.wasm'),
            '。', h('a', { href: 'https://www.ffmpeg.org/legal.html', target: '_blank', rel: 'noreferrer' }, 'FFmpeg 许可与商标说明'))))));
}
