'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = readFileSync(path.join(__dirname, '../launcher/TwitchPreviewCapture.cs'), 'utf8');
function playerScript(name, context) {
  const match = source.match(new RegExp(String.raw`private const string ${name} = """([\s\S]*?)""";`));
  assert.ok(match, `Missing ${name}`);
  return vm.runInContext(`(${match[1]})`, context);
}

function previewPlayer() {
  const state = { now: 1000, ad: true, live: false, blocked: false, offline: false, rejectPlay: false };
  const bounds = { left: 0, top: 0, width: 1600, height: 900, right: 1600, bottom: 900 };
  const visible = { getClientRects: () => [bounds], getBoundingClientRect: () => bounds };
  const player = {
    ...visible,
    closest: () => player,
    querySelectorAll: selector => selector.includes('live-badge') && state.live ? [visible] : []
  };
  const video = {
    ...visible, paused: true, ended: false, seeking: false, muted: false,
    readyState: 4, videoWidth: 1920, videoHeight: 1080, currentTime: 10, playCalls: 0,
    closest(selector) {
      if (selector === '.channel-root__player--offline') return state.offline ? player : null;
      return player;
    },
    play() {
      this.playCalls += 1;
      if (state.rejectPlay) return Promise.reject(new Error('Player is not ready'));
      this.paused = false;
      return Promise.resolve();
    },
    pause() { this.paused = true; }
  };
  const document = {
    hidden: true,
    querySelector: () => null,
    querySelectorAll(selector) {
      if (selector.startsWith('main video')) return [video];
      if (selector.includes('video-ad-')) return state.ad ? [visible] : [];
      if (selector.includes('[role="dialog"]')) return state.blocked ? [visible] : [];
      return [];
    }
  };
  const context = vm.createContext({
    document, location: { origin: 'https://www.twitch.tv', pathname: '/soloraidsbot', search: '', hash: '' },
    Date: { now: () => state.now }, innerWidth: 1600, innerHeight: 900,
    getComputedStyle: () => ({ visibility: 'visible', opacity: '1', objectFit: 'fill' })
  });
  const inspect = playerScript('InspectScript', context);
  const restore = playerScript('RestoreScript', context);
  return { state, video,
    inspect: () => inspect('soloraidsbot', 'read-1', 46_000, false, true),
    restore: () => restore('soloraidsbot', 'read-1', false) };
}

test('paused preroll plays muted and only yields a frame after the live stream resumes', () => {
  const preview = previewPlayer();
  const advertising = preview.inspect();
  assert.equal(advertising.state, 'interstitial');
  assert.equal(advertising.region, undefined);
  assert.equal(advertising.sourceImage, undefined);
  assert.equal(preview.video.playCalls, 1);
  assert.equal(preview.video.muted, true);

  preview.state.ad = false;
  preview.state.live = true;
  const live = preview.inspect();
  assert.equal(live.state, 'video');
  assert.equal(live.source.width, 1920);
  assert.equal(live.playbackTime, 10);
  assert.equal(live.region.width, 1600);
  preview.restore();
  assert.equal(preview.video.paused, true);
  assert.equal(preview.video.muted, false);
});

test('a rejected play attempt can recover on the same read without retrying every probe', async () => {
  const preview = previewPlayer();
  preview.state.rejectPlay = true;
  assert.equal(preview.inspect().state, 'interstitial');
  await Promise.resolve();
  preview.state.now += 350;
  preview.inspect();
  assert.equal(preview.video.playCalls, 1);
  preview.state.now += 650;
  preview.state.rejectPlay = false;
  preview.inspect();
  assert.equal(preview.video.playCalls, 2);
  assert.equal(preview.video.paused, false);
  preview.restore();
  assert.equal(preview.video.muted, false);
});

test('blocked, offline, expired and unverified players are not started', () => {
  for (const [change, expected] of [
    [{ blocked: true }, 'blocked'], [{ offline: true }, 'offline'],
    [{ now: 46_000 }, 'left'], [{ ad: false }, 'live-unknown']
  ]) {
    const preview = previewPlayer();
    Object.assign(preview.state, change);
    assert.equal(preview.inspect().state, expected);
    assert.equal(preview.video.playCalls, 0);
    assert.equal(preview.video.muted, false);
  }
});
