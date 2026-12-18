import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openHostedVoiceResult } from '../src/live/result-destination.ts';

test('a hosted selection delegates the exact path to its dashboard', async () => {
  const path = 'Teaching /Fixture/report.pdf';
  const opened: string[] = [];
  assert.equal(await openHostedVoiceResult(async file => { opened.push(file); return true; }, path), 'note');
  assert.deepEqual(opened, [path]);
});

test('a closed dashboard fails rather than silently treating the file as opened', async () => {
  await assert.rejects(openHostedVoiceResult(async () => false, 'Fixture/report.md'), /not available in Vault Control Center/);
});
