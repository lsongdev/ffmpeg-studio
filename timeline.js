import { h, useRef } from 'https://lsong.org/scripts/react/index.js';

export function timecode(value, hundredths = false) {
  const total = Math.floor(Math.max(0, Number(value) || 0) * 100 + .000001);
  const seconds = Math.floor(total / 100);
  const pad = (n) => String(n).padStart(2, '0');
  const base = (seconds >= 3600 ? `${Math.floor(seconds / 3600)}:${pad(Math.floor(seconds / 60) % 60)}` : pad(Math.floor(seconds / 60))) + ':' + pad(seconds % 60);
  return hundredths ? base + '.' + pad(total % 100) : base;
}

export function Timeline({ duration, start, end, current, screenshots, disabled, onBoundary, onSeek }) {
  const track = useRef(null);
  const gesture = useRef(null);
  const percent = (value) => `${Math.max(0, Math.min(100, (value / duration) * 100))}%`;
  const lower = Math.min(start, end);
  const upper = Math.max(start, end);
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  function move(event) {
    const state = gesture.current;
    if (disabled || !state || state.id !== event.pointerId) return;
    const box = track.current.getBoundingClientRect();
    if (!box.width) return;
    const pos = state.kind === 'seek' ? ((event.clientX - box.left) / box.width) * duration
      : state.initial + ((event.clientX - state.x) / box.width) * duration;
    if (state.kind === 'seek') onSeek(clamp(pos, 0, duration));
    else onBoundary(state.kind, pos);
  }
  function begin(event, kind, initial) {
    if (disabled || (event.button !== 0 && event.pointerType === 'mouse')) return;
    event.stopPropagation();
    gesture.current = { kind, id: event.pointerId, x: event.clientX, initial };
    event.currentTarget.setPointerCapture(event.pointerId);
    if (kind === 'seek') move(event);
  }
  function endGesture(event) {
    if (gesture.current?.id === event.pointerId) gesture.current = null;
  }
  const handlers = { onPointerMove: move, onPointerUp: endGesture, onPointerCancel: endGesture, onLostPointerCapture: endGesture };
  const handle = (kind, value, label, min, max) => h('button', {
    type: 'button', role: 'slider', disabled, className: 'trim-handle ' + kind,
    'aria-label': label, 'aria-valuemin': min, 'aria-valuemax': max, 'aria-valuenow': value, 'aria-valuetext': timecode(value, true),
    style: { left: percent(value) },
    onPointerDown: (event) => begin(event,kind,value),
    onKeyDown: (event) => {
      const scale = event.shiftKey ? 1 : .1;
      const values = { Home: min, End: max, ArrowLeft: value-scale, ArrowDown: value-scale, ArrowRight: value+scale, ArrowUp: value+scale };
      if (!(event.key in values)) return;
      event.preventDefault(); onBoundary(kind, values[event.key]);
    },
  }, h('span', { 'aria-hidden': 'true' }, kind === 'start' ? '❯' : '❮'));

  return h('div', { className: 'timeline' },
    h('div', { className: 'timeline-strip', ref: track, onPointerDown: (event) => begin(event,'seek',0), ...handlers },
      h('div', { className: 'filmstrip', 'aria-hidden': 'true' },
        ...screenshots.map(({t,url}) => h('img', { key:t, src:url, alt:'', draggable:false }))),
      h('div', { className: 'trim-shade', style: { insetInlineEnd: percent(duration-lower) } }),
      h('div', { className: 'trim-shade', style: { insetInlineStart: percent(upper) } }),
      h('div', { className: 'trim-selection', style: { left: percent(lower), right: percent(duration-upper) } }),
      h('div', { className: 'playhead', style: { left: percent(current) }, 'aria-hidden': 'true' }),
      handle('start', start, '裁切起点滑块', 0, end),
      handle('end', end, '裁切终点滑块', start, duration)),
    h('div', { className: 'timeline-ruler', 'aria-hidden': 'true' },
      ...[0, .25, .5, .75, 1].map((part) => h('span', { key:part }, timecode(part * duration, duration < 10)))));
}
