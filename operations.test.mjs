import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toolArgs, namedOutput, isAudio, presetArgs, presetFormats } from './operations.js';
test('precise trim validates order and duration and does not stream-copy', () => {
  assert.deepEqual(toolArgs('trim', {start:'0.3', end:'1.2'}, 'mp4', 3),
    {input:['-ss','0.3'], output:['-t','0.900']});
  assert.throws(() => toolArgs('trim', {start:'3', end:''}, 'mp4', 3), /超过/);
  assert.throws(() => toolArgs('trim', {start:'2', end:'1'}, 'mp4', 3), /大于/);
  assert.deepEqual(toolArgs('trim', {start:'0', end:''}, 'm4a', null).output, ['-vn','-c:a','aac']);
});
test('resize preserves aspect ratio and audio; lossless output omits bitrate', () => {
  assert.deepEqual(toolArgs('resize', {height:'720'}, 'mp4').output,
    ['-vf','scale=-2:720','-map','0:v:0','-map','0:a?']);
  assert.deepEqual(toolArgs('audio', {bitrate:'192'}, 'wav').output,
    ['-map','0:a:0','-vn','-c:a','pcm_s16le']);
  assert.throws(() => toolArgs('audio', {bitrate:'192'}, 'mp4'), /格式/);
});
test('filename follows chosen extension and cannot become a path', () => {
  assert.equal(namedOutput('练习.MP3', 'output', 'mp3'), '练习.mp3');
  assert.equal(namedOutput('本地/拷贝', 'output', 'mp4'), '本地_拷贝.mp4');
  assert.equal(namedOutput('', '原视频-converted', 'mp4'), '原视频-converted.mp4');
  assert.equal(isAudio({type:'',name:'recording.M4A'}), true);
});

test('preset editors validate their own controls and select compatible output formats', () => {
  assert.deepEqual(presetFormats('transcode-video'), ['mp4','mov','mkv']);
  assert.ok(presetFormats('volume-adjust', {type:'audio/wav',name:'sound.wav'}).includes('wav'));
  assert.deepEqual(presetArgs('rotate-90', {rotation:'180'}, 'mp4').output.slice(-2), ['-vf','hflip,vflip']);
  assert.deepEqual(presetArgs('volume-adjust', {gain:'175'}, 'm4a').output, ['-af','volume=1.75','-vn','-c:a','aac']);
  assert.throws(() => presetArgs('volume-adjust', {gain:'401'}, 'mp4'), /有效范围/);
  assert.throws(() => presetArgs('thumbnail', {capture:'3'}, 'jpg', 3), /有效范围/);
});
