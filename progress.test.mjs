import assert from 'node:assert/strict';
import { test } from 'node:test';
import { trackConversion } from './progress.js';
import { buildPipeline, defaults } from './pipeline.js';

function tracker(duration) {
  const reports = [];
  const update = trackConversion(duration, (percent) => reports.push(percent), () => reports.push('finishing'));
  const send = (time, phase='continue') => {
    update('out_time_us=' + time);
    update('progress=' + phase);
  };
  return { reports, send, update };
}

test('trim and speed use the planned output length, including advanced export', () => {
  const config = { enabled:['trim','speed','advanced'], mode:'video', ext:'mp4',
    values:{...defaults,start:'4',end:'16',speed:'2',extra:'-r 12'}, duration:20 };
  const { outputDuration } = buildPipeline(config);
  assert.equal(outputDuration,6);
  const t = tracker(outputDuration);
  t.send(1200000);
  t.send(3000000);
  t.send(2700000);
  t.send(5400000);
  t.send(6000000);
  t.send(6100000,'end');
  assert.deepEqual(t.reports,[20,50,90,'finishing']);
});

test('only complete progress records update the UI; end is never 99 or 100%', () => {
  const t = tracker(10);
  t.update('out_time_us=1200000');
  assert.deepEqual(t.reports,[]);
  t.update('progress=continue');
  t.send('N/A');
  t.send(-100);
  t.update('progress=continue');
  t.update('out_time_us=8000000\r\nprogress=continue');
  t.send(10000000,'end');
  assert.deepEqual(t.reports,[12,80,'finishing']);
});

test('unknown durations and still frames stay indeterminate', () => {
  const t = tracker(null);
  t.send(200000);
  t.send(1000000,'end');
  assert.deepEqual(t.reports,['finishing']);
  const settings = { enabled:['trim'], values:defaults, duration:3 };
  assert.equal(buildPipeline({...settings, mode:'frame',ext:'jpg'}).outputDuration,null);
  assert.equal(buildPipeline({...settings, duration:undefined, mode:'video',ext:'mp4'}).outputDuration,null);
});
