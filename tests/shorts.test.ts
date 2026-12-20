import test from 'node:test';
import assert from 'node:assert/strict';
import { createCaptionSegments, createScript, toWebVtt } from '../src/shorts-core.ts';

test('script generation uses the supplied topic and creates editable sections', () => {
  const script = createScript('un phare au milieu de la ville', 'mystere');
  assert.match(script, /un phare au milieu de la ville/);
  assert.equal(script.split('\n').length, 4);
});

test('captions split long phrases and cover the full duration without gaps', () => {
  const captions = createCaptionSegments('Un deux trois quatre cinq six sept huit neuf dix.', 20);
  assert.equal(captions.length, 2);
  assert.equal(captions[0].start, 0);
  assert.equal(captions.at(-1)?.end, 20);
  for (let i = 1; i < captions.length; i++) assert.equal(captions[i].start, captions[i - 1].end);
});

test('WebVTT output has numbered cues and valid timestamps', () => {
  const vtt = toWebVtt(createCaptionSegments('Bonjour. À bientôt !', 5));
  assert.match(vtt, /^WEBVTT\n\n1\n00:00:00\.000 --> /);
  assert.match(vtt, /\n2\n00:/);
});
