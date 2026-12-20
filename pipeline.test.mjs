import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildPipeline, defaults } from './pipeline.js';

const args = (enabled, mode, ext, values={}) => buildPipeline({enabled,mode,ext,values:{...defaults,...values},duration:3});
test('trim, rotate, scale, speed, and volume combine in one command', () => {
  const {input,output}=args(['trim','resize','geometry','speed','volume'],'video','mp4',
    {start:'.5',end:'2',height:'360',rotation:'90',speed:'1.5',gain:'75'});
  assert.deepEqual(input,['-ss','0.5']);
  assert.deepEqual(output,['-t','1','-map','0:v:0','-vf','transpose=1,scale=-2:360,setpts=(PTS-STARTPTS)/1.5',
    '-map','0:a?','-af','atempo=1.5,volume=0.75']);
});
test('audio exports use trim, speed and volume, not visual effects or mute', () => {
  const {output}=args(['trim','resize','geometry','speed','volume','mute'],'audio','mp3',{speed:'2',gain:'80'});
  assert.ok(!output.includes('-vf'));
  assert.ok(!output.includes('-an'));
  assert.deepEqual(output.slice(-2),['-af','atempo=2,volume=0.8']);
});
test('mute takes precedence; WebM uses the compatible VP8/Vorbis pair', () => {
  const {output}=args(['volume','mute','encoding'],'video','webm');
  assert.ok(!output.includes('-af'));
  assert.ok(output.includes('-an'));
  assert.ok(output.includes('libvpx'));
  assert.ok(!output.includes('libvorbis'));
  const normal = args([], 'video', 'webm').output;
  assert.ok(normal.includes('libvpx'));
  assert.ok(normal.includes('libvorbis'));
});
test('still frame offsets are measured from the start of the trimmed interval', () => {
  const {input,output}=args(['trim','speed','geometry'],'frame','jpg',{start:'.5',end:'2',capture:'.25',speed:'2',rotation:'90'});
  assert.deepEqual(input,['-ss','0.75']);
  assert.ok(output.includes('transpose=1'));
  assert.ok(!output.includes('-t'));
  assert.throws(()=>args(['trim'],'frame','png',{start:'.5',end:'2',capture:'2'}),/有效范围/);
});

test('left/right and up/down mirror use the axes of the rotated image', () => {
  const {output}=args(['geometry'],'video','mp4',{rotation:'90',flipH:true,flipV:true});
  assert.equal(output[output.indexOf('-vf')+1],'transpose=1,hflip,vflip');
});

test('cover JPEG uses the standard Huffman tables and writes a single image', () => {
  const jpg = args([], 'frame', 'jpg').output;
  assert.deepEqual(jpg.slice(0,10),['-frames:v','1','-update','1','-c:v','mjpeg','-huffman','default','-q:v','2']);
  const png = args([], 'frame', 'png').output;
  assert.deepEqual(png.slice(0,4),['-frames:v','1','-update','1']);
  assert.ok(!png.includes('-huffman'));
});

test('GIF trim bounds input buffering before palette generation and preserves speed', () => {
  const {input,output,outputDuration} = args(['trim','speed'],'gif','gif',{start:'0.5',end:'2.5',speed:'2'});
  assert.deepEqual(input,['-ss','0.5','-t','2']);
  assert.deepEqual(output.slice(0,2),['-t','1']);
  assert.match(output[output.indexOf('-vf')+1],/setpts=.*\/2,fps=10.*palettegen/);
  assert.equal(outputDuration,1);
});
