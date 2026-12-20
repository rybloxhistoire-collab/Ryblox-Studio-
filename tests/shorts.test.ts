import test from 'node:test';
import assert from 'node:assert/strict';
import { createActionSegments, createCaptionSegments, createCastFromText, createScript, toSrt, toWebVtt } from '../src/shorts-core.ts';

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

test('action segments retain script timing and recognize French movement verbs', () => {
  const actions = createActionSegments('Alex court dans la rue. Son amie lui fait signe.', 10);
  assert.deepEqual(actions.map((segment) => segment.action), ['run', 'wave']);
  assert.equal(actions[0].start, 0);
  assert.equal(actions.at(-1)?.end, 10);
});

test('cast keeps the selected lead and generates repeatable supporting actors from the story', () => {
  const script = 'Alex avance. Son amie regarde vers la place.';
  const first = createCastFromText(script, 'Alex');
  const second = createCastFromText(script, 'Alex');
  assert.deepEqual(first, second);
  assert.equal(first[0].name, 'Alex');
  assert.equal(first[0].role, 'principal');
  assert.equal(first.length, 2);
  assert.equal(first[1].role, 'ami');
});

test('SRT is numbered and compatible with common subtitle editors', () => {
  const srt = toSrt(createCaptionSegments('Bonjour. À bientôt !', 5));
  assert.match(srt, /^1\n00:00:00,000 --> /);
  assert.match(srt, /\n2\n00:/);
});
