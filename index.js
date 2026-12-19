import { ready } from 'https://lsong.org/scripts/dom/index.js';
import { h, render, useState, useEffect, useRef } from 'https://lsong.org/scripts/react/index.js';
import { FFmpeg, loadEngine } from 'https://lsong.org/scripts/ffmpeg/index.js?v=studio-20261219';

const ffmpeg = new FFmpeg();

import { describeError, generateThumbnails, getMimeType, getFileExt, readMediaDuration } from './media.js?v=workbench';
import { SourcePanel, EditorPanel, OutputPanel, ParameterDialog } from './panels.js?v=geometry-record';
import { inputStem, namedOutput, isAudio } from './operations.js?v=tools';
import { buildPipeline, defaults, modes } from './pipeline.js?v=geometry';
import { newSource, removeSource } from './sources.js';
import { probeMedia } from './probe.js';

const App = () => {
  const [engine, setEngine] = useState({ phase: 'downloading', received: 0, total: 0 });
  const [logs, setLogs] = useState([]);
  const [library,setLibrary] = useState({items:[],active:null});
  const sequence = useRef(0);
  const active = library.items.find((source) => source.id === library.active);
  const inputFile = active?.file;
  const { mode, outputExt, filename, enabled, settings } =
    active || {mode:'video',outputExt:'mp4',filename:'',enabled:['trim'],settings:defaults};
  const [outputInfo, setOutputInfo] = useState(null);
  const changeSource = (key, value) => {
    setLibrary((previous) => ({ ...previous,
      items: previous.items.map((source) => source.id !== previous.active ? source :
        { ...source, [key]: typeof value === 'function' ? value(source[key]) : value }),
    }));
  };
  const setMode = (value) => changeSource('mode',value);
  const setOutputExt = (value) => changeSource('outputExt',value);
  const setFilename = (value) => changeSource('filename',value);
  const setEnabled = (value) => changeSource('enabled',value);
  const setSettings = (value) => changeSource('settings',value);
  const [metadata, setMetadata] = useState(null);
  const [checkedFile, setCheckedFile] = useState(null);
  const [probingFile, setProbingFile] = useState(null);
  const probes = useRef(new WeakMap());
  const acceptMetadata = (duration,width,height) => {
    if (Number.isFinite(duration) && duration > 0)
      setMetadata((previous) => previous?.duration ? previous : { duration,width,height });
  };
  const [progress, setProgress] = useState(null);
  const [stage, setStage] = useState('');
  const [error, setError] = useState(null);
  const loadRef = useRef(null);
  const runningRef = useRef(false);
  const running = Boolean(stage);
  const [installEvent, setInstallEvent] = useState(null);
  const dialog = useRef(null);
  const picker = useRef(null);
  const chooseFile = () => picker.current?.click();
  useEffect(() => {
    const onPrompt = (event) => { event.preventDefault(); setInstallEvent(event); };
    const onInstall = () => setInstallEvent(null);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstall);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstall);
    };
  }, []);

  function clearCurrentMedia() {
    setMetadata(null);
    setCheckedFile(null);
    setOutputInfo(null);
    setProgress(null);
    setError(null);
    setLogs([]);
    setScreenshots([]);
    setLoadingThumbs(false);
  }
  function addFiles(files) {
    if (runningRef.current) return;
    const entries = Array.from(files || []).filter((file) => file instanceof File)
      .map((file) => newSource(++sequence.current,file));
    if (!entries.length) return;
    clearCurrentMedia();
    setLibrary((previous) => ({items:[...previous.items,...entries],active:entries[0].id}));
  }
  function activateFile(id) {
    if (runningRef.current || id === library.active) return;
    clearCurrentMedia();
    setLibrary((previous) => ({...previous,active:id}));
  }
  function forgetFile(id) {
    if (runningRef.current) return;
    if (id === library.active) clearCurrentMedia();
    setLibrary((previous) => removeSource(previous,id));
  }

  const [screenshots, setScreenshots] = useState([]);
  const [loadingThumbs, setLoadingThumbs] = useState(false);

  const initialize = async () => {
    if (loadRef.current) return;
    const controller = new AbortController();
    loadRef.current = controller;
    setEngine({ phase: 'downloading', received: 0, total: 0 });
    try {
      await loadEngine(ffmpeg, controller,
        (received, total) => setEngine({ phase: 'downloading', received, total }),
        () => setEngine({ phase: 'initializing' }));
      setEngine({ phase: 'ready' });
    } catch (error) {
      setEngine({ phase: 'failed', message: describeError(error) });
    } finally {
      loadRef.current = null;
    }
  };

  useEffect(() => {
    const log = ({ message }) => setLogs((entries) => [...entries.slice(-99), message]);
    const reportProgress = ({ progress }) => {
      if (Number.isFinite(progress) && progress >= 0) {
        setProgress(Math.min(99, Math.round(progress * 100)));
      }
    };
    ffmpeg.on('log', log);
    ffmpeg.on('progress', reportProgress);
    initialize();
    return () => {
      loadRef.current?.abort();
      ffmpeg.off('log', log);
      ffmpeg.off('progress', reportProgress);
      ffmpeg.terminate();
    };
  }, []);

  useEffect(() => {
    if (!inputFile) return;
    const controller = new AbortController();
    if (isAudio(inputFile)) {
      readMediaDuration(inputFile, controller.signal)
        .then((duration) => { if (!controller.signal.aborted && duration) setMetadata({ duration }); })
        .catch(() => {})
        .finally(() => { if (!controller.signal.aborted) setCheckedFile(inputFile); });
      return () => controller.abort();
    }
    if (inputFile.type.startsWith('image/')) return;
    setLoadingThumbs(true);
    generateThumbnails(inputFile, controller.signal, (duration, width, height) => {
      if (!controller.signal.aborted) acceptMetadata(duration,width,height);
    })
      .then((thumbs) => {
        if (!controller.signal.aborted) setScreenshots(thumbs);
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) { setLoadingThumbs(false); setCheckedFile(inputFile); }
      });
    return () => controller.abort();
  }, [inputFile]);

  useEffect(() => {
    if (!inputFile || checkedFile !== inputFile || metadata?.duration || engine.phase !== 'ready') return;
    let live = true;
    let pending = probes.current.get(inputFile);
    if (!pending) { pending = probeMedia(ffmpeg,inputFile); probes.current.set(inputFile,pending); }
    setProbingFile(inputFile);
    pending.then((data) => { if (live && data) acceptMetadata(data.duration,data.width,data.height); })
      .finally(() => { setProbingFile((file) => file === inputFile ? null : file); });
    return () => { live = false; };
  }, [inputFile, checkedFile, Boolean(metadata?.duration), engine.phase]);

  useEffect(() => () => {
    if (outputInfo) URL.revokeObjectURL(outputInfo.url);
  }, [outputInfo]);

  const run = async () => {
    if (!inputFile || engine.phase !== 'ready' || runningRef.current) return;
    if (!ffmpeg.loaded) {
      setEngine({ phase: 'failed', message: '转换引擎已停止，请重新加载。' });
      return;
    }

    const ext = outputExt.trim().toLowerCase();
    if (!/^[a-z0-9]+$/.test(ext)) {
      setError('请输入有效的输出格式，例如 mp3 或 mp4。');
      return;
    }
    if (!inputFile.size) {
      setError('所选文件为空，请选择其他文件。');
      return;
    }

    runningRef.current = true;
    setStage('正在读取文件…');
    setProgress(null);
    setOutputInfo(null);
    setError(null);
    setLogs([]);

    const inName = 'input' + getFileExt(inputFile.name);
    const outName = 'output.' + ext;
    let failureMessage = '请检查 FFmpeg 参数';
    let inputWritten = false;
    let conversionStarted = false;
    try {
      const args = buildPipeline({enabled,mode,ext,values:settings,duration:metadata?.duration});
      const cmd = ['-loglevel', 'warning',
        ...args.input, '-i', inName, ...args.output, outName];

      failureMessage = '读取输入文件失败';
      await ffmpeg.writeFile(inName, new Uint8Array(await inputFile.arrayBuffer()));
      inputWritten = true;
      setStage('正在转换…');
      failureMessage = '转换失败，请检查文件是否包含所需的音频或视频轨道，或查看输出区的日志';
      conversionStarted = true;
      const exitCode = await ffmpeg.exec(cmd);
      if (exitCode !== 0) throw new Error(`FFmpeg 退出码 ${exitCode}`);

      setStage('正在读取转换结果…');
      failureMessage = '读取转换结果失败';
      const data = await ffmpeg.readFile(outName);
      if (!data.byteLength) throw new Error('输出文件为空');
      const blob = new Blob([data], { type: getMimeType(ext) });
      const url = URL.createObjectURL(blob);
      setOutputInfo({ name: namedOutput(filename, inputStem(inputFile.name) + '-converted', ext), size: blob.size, url, ext });
    } catch (error) {
      setError(`${failureMessage}（${describeError(error)}）。`);
      if (!ffmpeg.loaded) {
        setEngine({ phase: 'failed', message: '转换引擎已停止，请重新加载。' });
      }
    } finally {
      const cleanup = [];
      if (inputWritten) cleanup.push(ffmpeg.deleteFile(inName));
      if (conversionStarted) cleanup.push(ffmpeg.deleteFile(outName));
      await Promise.allSettled(cleanup);
      runningRef.current = false;
      setStage('');
      setProgress(null);
    }
  };

  const updateOption = (write) => (value) => {
    write(value);
    setOutputInfo(null);
    setError(null);
    setLogs([]);
  };

  const changeMode = (next) => {
    if (next === mode) return;
    updateOption(setMode)(next);
    setOutputExt(modes[next].formats[0]);
  };
  const toggleTool = (key) => updateOption(setEnabled)((keys) =>
    keys.includes(key) ? keys.filter((id) => id !== key) : [...keys,key]);
  const changeSetting = (key, value) => updateOption(setSettings)((previous) => ({ ...previous, [key]: value }));
  const result = outputInfo && { ...outputInfo,
    name: namedOutput(filename, inputStem(inputFile?.name) + '-converted', outputInfo.ext) };
  const openDialog = (view) => dialog.current.open(view);
  const runningLabel = progress === null ? stage : `${stage} ${progress}%`;
  const exportAction = engine.phase === 'failed'
    ? h('button', { className: 'primary', type: 'button', onClick: initialize }, '重新加载引擎')
    : result && !running
      ? h('a', { className: 'primary', href: result.url, download: result.name }, '保存文件 ↓')
      : h('button', { className: 'primary', type: 'button', onClick: run,
        disabled: !inputFile || engine.phase !== 'ready' || running }, running ? '导出中…' : '导出文件 ↓');
  return h('div', { className: 'workspace' },
    h('header', { className: 'app-header' },
      h('div', { className: 'brand' },
        h('span', { className: 'brand-mark', 'aria-hidden': 'true' }, '◫'),
        h('h1', null, 'FFmpeg Studio'), h('small', null, '音视频工作台')),
      h('div', { className: 'header-actions' },
        installEvent && h('button', { className: 'quiet install-button', type: 'button', onClick: async () => {
          try { await installEvent.prompt(); } finally { setInstallEvent(null); }
        } }, '安装应用'),
        h('button', { className: 'icon-button', type: 'button', 'aria-label': '关于与安装', title: '关于与安装', onClick: () => openDialog('about') }, '?'))),
    h('input', { ref: picker, type: 'file', multiple: true, hidden: true, disabled: running, onChange: (event) => {
      addFiles(event.currentTarget.files); event.currentTarget.value = '';
    } }),
    h('main', { className: 'panels' },
      h(SourcePanel, { entries:library.items, activeId:library.active, addFiles, activateFile, forgetFile, chooseFile, running, openDialog, metadata }),
      h(EditorPanel, { key:library.active, file: inputFile, result, screenshots, loadingThumbs:loadingThumbs || (!!inputFile && (probingFile === inputFile || (!inputFile.type.startsWith('image/') && checkedFile !== inputFile))), enabled, toggleTool, mode,
        settings, changeSetting, metadata, acceptMetadata, running:running || !active }),
      h(OutputPanel, { outputExt, setOutputExt: updateOption(setOutputExt), outputInfo: result, running:running || !active, error, logs, openDialog, filename,
        setFilename, suggestedName: inputFile ? inputStem(inputFile.name) + '-converted' : 'output',
        mode, changeMode, changeSetting, settings, formats: modes[mode].formats, exportAction,
        advanced:enabled.includes('advanced'),toggleAdvanced:()=>toggleTool('advanced') })),
    h('footer', { className: 'actionbar' },
      h('div', { className: 'engine', 'data-phase': engine.phase },
        h('div', { role: 'status', className: 'status-line' }, h('span', { className: 'status-dot' }),
          running ? runningLabel : {
            downloading: engine.total ? `下载引擎 ${Math.min(100, Math.floor(engine.received / engine.total * 100))}%` : '正在下载引擎…',
            initializing: '正在初始化引擎…', ready: result ? '转换完成' : '引擎就绪', failed: '引擎加载失败',
          }[engine.phase]),
        (running || ['downloading', 'initializing'].includes(engine.phase)) && h('progress', {
          'aria-label': running ? '转换进度' : '引擎加载进度',
          max: running ? 100 : engine.total || 1,
          value: running ? progress ?? undefined : engine.total ? engine.received : undefined,
        }),
        engine.phase === 'failed' && h('span', { className: 'engine-error', role: 'alert' }, engine.message)),
      h('span', { className: 'privacy' }, '文件只在本机处理')),
    h(ParameterDialog, { api:dialog, logs, selectFile:(file)=>addFiles([file]) }));
};

ready(() => {
  render(h(App), document.getElementById('app'));
});
