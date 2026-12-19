import assert from 'node:assert/strict';
import {test} from 'node:test';
import {buildPipeline, defaults} from './pipeline.js?v=sources';
import {extraOptions} from './extra-options.js';

test('expert overrides replace only the specified output flag',()=>{
  const {output}=buildPipeline({enabled:['encoding','advanced'],mode:'video',ext:'mp4',values:{...defaults,
    extra:'-crf 19 -r 24 -movflags +faststart'}});
  assert.equal(output.filter((v)=>v==='-crf').length,1);
  assert.ok(output.includes('libx264'));
  assert.deepEqual(output.slice(-6),['-crf','19','-r','24','-movflags','+faststart']);
});
test('expert settings cannot introduce input or output paths',()=>{
  assert.throws(()=>extraOptions('-i other.mp4','video','mp4',false),/不支持/);
  assert.throws(()=>extraOptions('-r test.mp4','video','mp4',false),/无效/);
  assert.throws(()=>extraOptions('-ar 48000 -ac','audio','m4a',false),/成对/);
});
test('expert settings reject incompatible formats and muted audio',()=>{
  assert.throws(()=>extraOptions('-preset fast','video','webm',false),/不兼容/);
  assert.throws(()=>extraOptions('-ar 48000','video','mp4',true),/不兼容/);
  assert.deepEqual(extraOptions('-ar 48000 -ac 2','audio','m4a',false),['-ar','48000','-ac','2']);
});
