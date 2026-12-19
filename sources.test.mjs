import assert from 'node:assert/strict';
import {test} from 'node:test';
import {newSource,removeSource} from './sources.js';

test('each loaded file owns its edit settings and default format', () => {
  const a=newSource(1,new File(['x'],'test.mp4',{type:'video/mp4'}));
  const b=newSource(2,new File(['y'],'test.wav',{type:'audio/wav'}));
  assert.equal(a.mode,'video');
  assert.equal(b.outputExt,'m4a');
  a.settings.start='1.25'; a.enabled.push('resize');
  assert.equal(b.settings.start,'0');
  assert.deepEqual(b.enabled,['trim']);
});
test('removal only drops the chosen source and selects a nearby one if needed', () => {
  const items=[{id:1},{id:2},{id:3}];
  assert.deepEqual(removeSource({items,active:2},1),{items:[{id:2},{id:3}],active:2});
  assert.deepEqual(removeSource({items,active:2},2),{items:[{id:1},{id:3}],active:3});
  assert.deepEqual(removeSource({items:[{id:3}],active:3},3),{items:[],active:null});
});
