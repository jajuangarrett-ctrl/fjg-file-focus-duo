import assert from 'node:assert/strict';
import test from 'node:test';
import {getChatBackend,migrateBackendProfiles} from '../src/live/backend-profile.ts';

test('new and old stock setups use Astra High independently in both modes', () => {
  for (const raw of [undefined, { liveBackendModel: 'gpt-5.6-terra' }]) {
    const profiles = migrateBackendProfiles(raw);
    for (const mode of ['find','answer'] as const)
      assert.deepEqual(getChatBackend(profiles,mode),{model:'gpt-6.3-astra',effort:'high'});
  }
});

test('existing custom model and later manual Terra choice are preserved', () => {
  const earlier = migrateBackendProfiles({liveBackendModel:'custom-model'});
  assert.deepEqual(getChatBackend(earlier,'find'),{model:'custom-model',effort:'default'});
  assert.deepEqual(getChatBackend(earlier,'answer'),{model:'gpt-6.3-astra',effort:'high'});
  const updated = migrateBackendProfiles({liveBackendModel:'gpt-5.6-terra',liveFindReasoning:'low',
    liveAnswerModel:'gpt-6.2-astra',liveAnswerReasoning:'medium'});
  assert.deepEqual(getChatBackend(updated,'find'),{model:'gpt-5.6-terra',effort:'low'});
  assert.deepEqual(getChatBackend(updated,'answer'),{model:'gpt-6.2-astra',effort:'medium'});
});
