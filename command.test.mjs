import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseArgs, toggleOpt, outputName } from './command.js';

test('handles filters, empty arguments, and quoted text without shell expansion', () => {
  assert.deepEqual(parseArgs('-vf "scale=480:-1; format=yuv420p"\t\n-metadata \'title=Two words\' "" $HOME'), [
    '-vf', 'scale=480:-1; format=yuv420p', '-metadata', 'title=Two words', '', '$HOME',
  ]);
});
test('reports unterminated quotes', () => {
  assert.throws(() => parseArgs('-vf "scale=2:2'), /引号没有闭合/);
});
test('replaces conflicting shortcut flags and preserves quoted filters', () => {
  assert.deepEqual(parseArgs(toggleOpt('-vf "scale=480:-1,format=yuv420p" -b:a 128k', '-b:a 192k')), [
    '-vf', 'scale=480:-1,format=yuv420p', '-b:a', '192k',
  ]);
  assert.equal(toggleOpt('-vn -an', '-an'), '-vn');
  assert.deepEqual(parseArgs(toggleOpt('-vf "setpts=0.5*PTS" -af atempo=2.0', '-vf "setpts=0.5*PTS" -af "atempo=2.0"')), []);
});
test('download name preserves the input stem', () => {
  assert.equal(outputName('一段录音.v2.wav','mp3'), '一段录音.v2-converted.mp3');
  assert.equal(outputName('no-extension','mp4'), 'no-extension-converted.mp4');
});
