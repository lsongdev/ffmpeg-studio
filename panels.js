import { h, useRef, useState } from 'https://lsong.org/scripts/react/index.js';
import { formatFileSize } from './media.js';

const labels = { input: '输入', process: '处理', output: '输出' };

const paths = {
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

export function InputPanel({ file, selectFile, screenshots, loadingThumbs, thumbError, running, openDialog }) {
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
      !file && h('span', { className: 'drop-hint muted' }, '或拖入视频、音频或图片')),
    file && h('div', { className: 'detail-row' },
      h('div', { className: 'file-name' },
        h('strong', { title: file.name }, file.name),
        h('small', { className: 'muted' }, formatFileSize(file.size))),
      screenshots.length > 0 && h('button', { type: 'button', className: 'text-button', onClick: () => openDialog('input-preview') }, '预览'),
      loadingThumbs && h('small', { className: 'muted', role: 'status' }, '读取预览…')),
    thumbError && h('small', { className: 'muted', role: 'status' }, thumbError));
}

export function ProcessPanel({ preset, applyPreset, presets, running, openDialog, commandPreview }) {
  return h(Panel, { id: 'process' },
    h('div', { className: 'control-row' },
      h('label', { className: 'field' }, h('span', { className: 'sr-only' }, '转换预设'),
        h('select', { value: preset.id, disabled: running, onChange: (e) => applyPreset(presets.find((p) => p.id === e.currentTarget.value)) },
          ...presets.map(({ id, label }) => h('option', { value: id, key: id }, label)))),
      h('button', { type: 'button', className: 'quiet', onClick: () => openDialog('params') }, '高级参数')),
    h('div', { className: 'command-card' }, h('span', { className: 'muted' }, '命令预览'), h('pre', null, commandPreview)));
}

const formats = ['mp4', 'webm', 'mov', 'avi', 'mkv', 'gif', 'mp3', 'm4a', 'wav', 'ogg', 'aac', 'flac', 'jpg', 'png'];
const previewKind = (ext) =>
  /^(mp4|webm|mov)$/.test(ext) ? 'video'
    : /^(mp3|m4a|wav|ogg|aac|flac)$/.test(ext) ? 'audio'
    : /^(jpg|jpeg|png|gif)$/.test(ext) ? 'img' : null;

export function OutputPanel({ outputExt, setOutputExt, outputInfo, running, error, logs, openDialog, preset }) {
  return h(Panel, { id: 'output' },
    h(FormatPicker, { key: preset.id, outputExt, setOutputExt, running }),
    error && h('p', { className: 'error-note', role: 'alert' }, error),
    (outputInfo || (error && logs.length > 0)) && h('div', { className: 'detail-row' },
      outputInfo && h('div', { className: 'file-name' },
        h('strong', { title: outputInfo.name }, outputInfo.name),
        h('small', { className: 'muted' }, formatFileSize(outputInfo.size))),
      outputInfo && previewKind(outputInfo.ext) && h('button', { type: 'button', className: 'text-button', onClick: () => openDialog('output-preview') }, '预览'),
      logs.length > 0 && h('button', { type: 'button', className: 'text-button', onClick: () => openDialog('logs') }, '日志')));
}

function FormatPicker({ outputExt, setOutputExt, running }) {
  const [custom, setCustom] = useState(!formats.includes(outputExt));
  return h('div', { className: 'control-row' },
    h('label', { className: 'field' }, h('span', { className: 'sr-only' }, '输出格式'),
      h('select', { value: custom ? 'custom' : outputExt, disabled: running, onChange: (e) => {
        const choice = e.currentTarget.value;
        setCustom(choice === 'custom');
        setOutputExt(choice === 'custom' ? '' : choice);
      } }, ...formats.map((format) => h('option', { key: format, value: format }, format.toUpperCase())),
        h('option', { value: 'custom' }, '自定义格式'))),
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

export function ParameterDialog({ api, running, groups, commandPreview, logs, outputInfo, screenshots, toggleOpt }) {
  const modal = useRef(null);
  const [view, setView] = useState('about');
  api.current = { open: (next) => { setView(next); modal.current.showModal(); } };
  const titles = { params: '高级参数', logs: '转换日志', about: '关于 FFmpeg Studio',
    'input-preview': '输入视频预览', 'output-preview': '输出文件预览' };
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
