import { h, useRef, useState } from 'https://lsong.org/scripts/react/index.js';
import { formatFileSize } from './media.js';

export const steps = [
  { id: 'input', label: '输入', title: '选择文件' },
  { id: 'process', label: '处理', title: '设置转换' },
  { id: 'output', label: '输出', title: '预览与下载' },
];

const paths = {
  input: 'M12 16V4m-4 4 4-4 4 4M5 15v5h14v-5',
  process: 'M4 7h16M4 17h16M9 4v6m6 4v6',
  output: 'M12 4v12m-4-4 4 4 4-4M5 17v3h14v-3',
  file: 'M7 3h7l4 4v14H6V3h1m7 0v5h4M9 13h6m-6 4h6',
};
const icon = (name, size = 20) => h('svg', { width: size, height: size, viewBox: '0 0 24 24',
  fill: 'none', stroke: 'currentColor', 'stroke-width': 1.7, 'stroke-linecap': 'round',
  'stroke-linejoin': 'round', 'aria-hidden': 'true' }, h('path', { d: paths[name] }));

function Panel({ index, children }) {
  const { id, title, label } = steps[index];
  return h('section', { className: 'panel', id: 'panel-' + id, 'aria-label': label, tabIndex: 0 },
    h('div', { className: 'panel-head' }, h('span', { className: 'panel-icon' }, icon(id)),
      h('div', null, h('span', { className: 'kicker' }, `0${index + 1} / ${label}`), h('h2', null, title))),
    h('div', { className: 'panel-body' }, children));
}

export function InputPanel({ file, selectFile, screenshots, loadingThumbs, thumbError, running, next }) {
  const picker = useRef(null);
  const [drag, setDrag] = useState(false);
  return h(Panel, { index: 0 },
    h('input', { ref: picker, type: 'file',
      hidden: true, disabled: running, onChange: (e) => {
        selectFile(e.currentTarget.files[0]); e.currentTarget.value = '';
      } }),
    h('button', { type: 'button', className: 'dropzone' + (drag ? ' dragging' : '') + (file ? ' compact' : ''),
      disabled: running, onClick: () => picker.current.click(),
      onDragOver: (event) => { event.preventDefault(); if (!running) setDrag(true); },
      onDragLeave: () => setDrag(false),
      onDrop: (event) => { event.preventDefault(); setDrag(false); if (!running) selectFile(event.dataTransfer.files[0]); } },
      h('span', { className: 'drop-icon' }, icon('input', 24)),
      h('strong', null, file ? '更换文件' : '点此选取文件'),
      h('span', { className: 'muted' }, file ? '也可拖入替换' : '或拖入一个视频、音频或图片')),
    file && h('div', { className: 'file-card' }, h('span', { className: 'file-icon' }, icon('file')),
      h('div', null, h('strong', { title: file.name }, file.name), h('small', null, formatFileSize(file.size)))),
    (loadingThumbs || thumbError) && h('small', { className: 'muted', role: 'status' }, loadingThumbs ? '正在生成视频预览…' : thumbError),
    screenshots.length > 0 && h('div', { className: 'thumbnails', 'aria-label': '视频缩略图' },
      ...screenshots.map(({ t, url }, i) => h('div', { key: i }, h('img', { src: url, alt: `第 ${t} 秒` }), h('small', null, `${t}s`)))),
    file && h('button', { type: 'button', className: 'quiet next-step', onClick: next }, '下一步：设置转换 →'));
}

export function ProcessPanel({ preset, applyPreset, presets, running, openDialog, commandPreview, hasFile, chooseFile }) {
  return h(Panel, { index: 1 },
    h('label', { className: 'field' }, h('span', null, '转换预设'),
      h('select', { value: preset.id, disabled: running, onChange: (e) => applyPreset(presets.find((p) => p.id === e.currentTarget.value)) },
        ...presets.map(({ id, label }) => h('option', { value: id, key: id }, label)))),
    h('div', { className: 'shortcuts', 'aria-label': '常用预设' },
      ...presets.filter(({ id }) => ['extract-audio', 'transcode-video', 'trim-video', 'mute-video'].includes(id)).map((p) =>
        h('button', { className: 'chip', key: p.id, type: 'button', disabled: running,
          'aria-pressed': p.id === preset.id, onClick: () => applyPreset(p) }, p.label))),
    h('div', { className: 'command-card' }, h('div', { className: 'command-title' }, h('span', null, '命令预览'),
      h('button', { type: 'button', className: 'text-button', onClick: () => openDialog('params') }, '高级参数 →')),
      h('pre', null, commandPreview)),
    !hasFile && h('button', { type: 'button', className: 'quiet next-step', onClick: chooseFile }, '先选择文件 →'));
}

const formats = ['mp4', 'webm', 'mov', 'avi', 'mkv', 'gif', 'mp3', 'm4a', 'wav', 'ogg', 'aac', 'flac', 'jpg', 'png'];
export function OutputPanel({ outputExt, setOutputExt, outputInfo, running, runningLabel, error, logs, openDialog }) {
  const ext = outputInfo?.ext;
  const [previewError, setPreviewError] = useState(null);
  const canShow = !previewError || previewError !== outputInfo?.url;
  const failedPreview = () => setPreviewError(outputInfo.url);
  return h(Panel, { index: 2 },
    h('label', { className: 'field' }, h('span', null, '输出格式'),
      h('input', { type: 'text', list: 'formats', value: outputExt, disabled: running,
        inputMode: 'text', autocapitalize: 'none', spellcheck: false,
        placeholder: '例如 mp4', onInput: (e) => setOutputExt(e.currentTarget.value) })),
    h('datalist', { id: 'formats' }, ...formats.map((format) => h('option', { key: format, value: format }))),
    h('div', { className: 'shortcuts', 'aria-label': '常用格式' }, ...['mp4','webm','mp3','m4a','gif'].map((format) =>
      h('button', { type: 'button', key: format, className: 'chip', disabled: running,
        'aria-pressed': outputExt === format, onClick: () => setOutputExt(format) }, format.toUpperCase()))),
    error && h('p', { className: 'error-note', role: 'alert' }, error),
    !outputInfo && !error && h('div', { className: 'empty-output' }, h('span', { className: 'drop-icon' }, icon('output', 22)),
      h('strong', null, running ? '正在处理文件' : '转换结果将在这里显示'),
      h('small', { className: 'muted' }, running ? runningLabel : '可预览支持的格式，也可直接下载')),
    outputInfo && h('div', { className: 'result' },
      h('div', { className: 'file-card' }, h('span', { className: 'file-icon' }, icon('file')),
        h('div', null, h('strong', { title: outputInfo.name }, outputInfo.name), h('small', null, formatFileSize(outputInfo.size)))),
      canShow && /^(mp4|webm|mov)$/.test(ext) && h('video', { key: outputInfo.url, src: outputInfo.url, controls: true, playsInline: true, onError: failedPreview }),
      canShow && /^(mp3|m4a|wav|ogg|aac|flac)$/.test(ext) && h('audio', { key: outputInfo.url, src: outputInfo.url, controls: true, onError: failedPreview }),
      canShow && /^(jpg|jpeg|png|gif)$/.test(ext) && h('img', { key: outputInfo.url, src: outputInfo.url, alt: '转换结果', onError: failedPreview }),
      !canShow && h('small', { className: 'muted' }, '浏览器无法预览此文件，仍可下载。'),
      h('a', { className: 'download', href: outputInfo.url, download: outputInfo.name }, icon('output', 17), '下载文件')),
    logs.length > 0 && h('button', { type: 'button', className: 'text-button log-button', onClick: () => openDialog('logs') }, '查看转换日志'));
}

export function ParameterDialog({ api, running, groups, commandPreview, logs, toggleOpt }) {
  const modal = useRef(null);
  const [view, setView] = useState('about');
  api.current = { open: (next) => { setView(next); modal.current.showModal(); } };
  const titles = { params: '高级参数', logs: '转换日志', about: '关于 FFmpeg Studio' };
  return h('dialog', { ref: modal, 'aria-labelledby': 'dialog-title',
    onClick: (e) => { if (e.target === modal.current) modal.current.close(); } },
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
        view === 'logs' && h('pre', null, logs.join('\n')),
        view === 'about' && h('div', { className: 'about' },
          h('p', null, '音视频文件在浏览器内转换，不会上传。首次使用需要下载转换引擎。'),
          h('p', null, 'iPhone / iPad：在 Safari 的分享菜单选择「添加到主屏幕」。桌面浏览器：通过地址栏或浏览器菜单安装。'),
          h('p', null, '本工具使用 ', h('a', { href: 'https://ffmpegwasm.netlify.app/', target: '_blank', rel: 'noreferrer' }, 'ffmpeg.wasm'),
            '。', h('a', { href: 'https://www.ffmpeg.org/legal.html', target: '_blank', rel: 'noreferrer' }, 'FFmpeg 许可与商标说明'))))));
}
