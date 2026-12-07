'use strict';

const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { setImmediate: flushEvents } = require('node:timers/promises');
const vm = require('node:vm');

const appPath = path.join(__dirname, '../desktop/ui/app.js');
const appSource = readFileSync(appPath, 'utf8');
const login = 'luckbot9';

async function launchProgressUi(scans = []) {
  const elements = new Map();
  const messages = [];
  const timers = new Map();
  const scanRequests = [];
  let autoProgressRead = true;
  const document = new EventTarget();
  document.getElementById = id => {
    if (!elements.has(id)) {
      elements.set(id, Object.assign(new EventTarget(), {
        classList: { toggle() {} },
        removeAttribute() {},
        click() {
          if (!this.disabled) this.dispatchEvent(new Event('click'));
        }
      }));
    }
    return elements.get(id);
  };
  document.querySelectorAll = () => [];
  const webview = Object.assign(new EventTarget(), {
    postMessage(message) { messages.push({ ...message }); }
  });
  const window = Object.assign(new EventTarget(), { chrome: { webview }, crypto: { randomUUID }, location: {} });

  vm.runInNewContext(appSource, {
    window, document, AbortController, AbortSignal, atob,
    fetch: async (url, options) => {
      let data;
      if (url === '/api/state') {
        data = { settings: { autoProgressRead, watchedChannels: [login] } };
      } else if (url.startsWith('/api/screen-scan?')) {
        assert.equal(url, `/api/screen-scan?login=${login}&layout=video&source=live`);
        assert.equal(options.method, 'POST');
        assert.equal(options.headers['Content-Type'], 'image/jpeg');
        scanRequests.push(options.body);
        assert.ok(scans.length, 'Expected a screen-scan response');
        data = scans.shift();
      } else {
        assert.equal(url, '/api/progress-read/settings');
        assert.equal(options.method, 'POST');
        autoProgressRead = JSON.parse(options.body).enabled;
        data = { enabled: autoProgressRead };
      }
      return { ok: true, text: async () => JSON.stringify(data) };
    },
    setTimeout(callback, delay) {
      const id = Symbol();
      timers.set(id, { callback, delay });
      return id;
    },
    clearTimeout(id) { timers.delete(id); },
    setInterval() {}
  }, { filename: appPath });
  await flushEvents();

  return {
    readButton: elements.get('read-progress'),
    cancelButton: elements.get('cancel-progress-read'),
    autoRead: elements.get('auto-progress-read'),
    readResults: elements.get('progress-read-results'),
    scanRequests,
    posted: type => messages.filter(message => message.type === type),
    fireTimer(delay) {
      const entry = [...timers].find(([, timer]) => timer.delay === delay);
      assert.ok(entry, `Expected a ${delay} ms timer`);
      const [id, timer] = entry;
      timers.delete(id);
      timer.callback();
    },
    reply(request, interrupted, frames = []) {
      const { requestId, login } = request;
      webview.dispatchEvent(new MessageEvent('message', {
        data: { type: 'twitch-channel-read', requestId, login, frames, interrupted }
      }));
    }
  };
}

test('进度读取取消后等待桌面回传，关闭自动轮询后仍以后台方式手动读取', async () => {
  const ui = await launchProgressUi();
  assert.equal(ui.autoRead.checked, true);
  ui.fireTimer(1);
  const reads = () => ui.posted('read-twitch-channel');
  assert.equal(reads().length, 1);
  const [oldRead] = reads();
  assert.equal(oldRead.login, login);
  assert.equal(oldRead.background, true);

  ui.cancelButton.click();
  assert.deepEqual(ui.posted('cancel-twitch-channel-read').map(message => message.requestId), [oldRead.requestId]);
  ui.autoRead.checked = false;
  ui.autoRead.dispatchEvent(new Event('change'));
  await flushEvents();
  assert.equal(ui.autoRead.checked, false);
  assert.equal(ui.readButton.disabled, true);
  ui.readButton.click();
  assert.equal(reads().length, 1);

  ui.reply(oldRead, true);
  await flushEvents();
  assert.equal(ui.readButton.disabled, false);
  assert.equal(reads().length, 1);
  ui.readButton.click();
  assert.equal(reads().length, 2);
  const manualRead = reads()[1];
  assert.equal(manualRead.login, login);
  assert.notEqual(manualRead.requestId, oldRead.requestId);
  assert.equal(manualRead.background, true);
});

test('桌面返回 interrupted 后保留下一轮自动轮询', async () => {
  const ui = await launchProgressUi();
  ui.fireTimer(1);
  const [request] = ui.posted('read-twitch-channel');
  ui.reply(request, true);
  await flushEvents();

  assert.equal(ui.autoRead.checked, true);
  assert.equal(ui.readButton.disabled, false);
  assert.deepEqual(ui.posted('schedule-progress-poll').map(message => message.delayMs), [1, 0, 120_000]);
  ui.fireTimer(120_000);
  const reads = ui.posted('read-twitch-channel');
  assert.equal(reads.length, 2);
  assert.notEqual(reads[1].requestId, request.requestId);
  assert.equal(reads[1].background, true);
});

test('不同画面合计读到 32 条进度时可正常确认其中 30 条，队列零人保持可见', async () => {
  const reports = Array.from({ length: 32 }, (_, index) => ({
    activityId: 'kingsFall', encounterCode: `encounter_${index}`, difficultyCode: 'N'
  }));
  const first = reports.slice(0, 31);
  const second = reports.slice(1);
  const secondScan = { queueLength: 0, reports: reports.map((report, index) => ({
    ...report, status: index > 0 && index < 31 ? 'available' : 'candidate'
  })), result: { reports: second } };
  const ui = await launchProgressUi([
    { queueLength: 0, reports: first.map(report => ({ ...report, status: 'candidate' })), result: { reports: first } },
    secondScan, { ...secondScan, duplicate: true }
  ]);
  ui.fireTimer(1);
  ui.reply(ui.posted('read-twitch-channel')[0], false, ['AQ==', 'Ag==']);
  await flushEvents();

  assert.equal(ui.posted('read-twitch-channel').length, 2);
  ui.reply(ui.posted('read-twitch-channel')[1], false, ['Ag==']);
  await flushEvents();

  assert.equal(ui.scanRequests.length, 3);
  assert.equal(ui.posted('read-twitch-channel').length, 2, 'a partial confirmation must not cause unbounded retries');
  assert.equal(ui.readButton.disabled, false);
  assert.match(ui.readResults.innerHTML, /@luckbot9/);
  assert.match(ui.readResults.innerHTML, /读到 32 条进度，已确认 30 条 · 队列 0 人/);
  assert.doesNotMatch(ui.readResults.innerHTML, /read-result error/);
});

test('重复画面复用当前帧进度与队列，历史进度不计入本轮且不会新增确认', async () => {
  const current = { activityId: 'kingsFall', encounterCode: 'Warpriest', difficultyCode: 'N' };
  const historical = { ...current, encounterCode: 'Oryx' };
  for (const [status, confirmed] of [['candidate', 0], ['available', 1]]) {
    const scan = { duplicate: true, recognized: false, queueLength: 0,
      reports: [{ ...current, status }, { ...historical, status: 'candidate' }],
      result: { reports: [current] } };
    const ui = await launchProgressUi([scan, scan]);
    ui.fireTimer(1);
    ui.reply(ui.posted('read-twitch-channel')[0], false, ['AQ==']);
    await flushEvents();
    if (!confirmed) {
      assert.equal(ui.posted('read-twitch-channel').length, 2);
      ui.reply(ui.posted('read-twitch-channel')[1], false, ['AQ==']);
      await flushEvents();
    }

    assert.equal(ui.scanRequests.length, confirmed ? 1 : 2);
    assert.equal(ui.readButton.disabled, false);
    assert.match(ui.readResults.innerHTML, new RegExp(`读到 1 条进度，已确认 ${confirmed} 条 · 队列 0 人 · 只取到一张画面 · 有画面重复`));
  }
});

test('自动轮询只取到一张候选画面时沿用同频道补采机制', async () => {
  const report = { activityId: 'kingsFall', encounterCode: 'Warpriest', difficultyCode: 'N' };
  const scan = { queueLength: 0, result: { reports: [report] } };
  const ui = await launchProgressUi([
    { ...scan, reports: [{ ...report, status: 'candidate' }] },
    { ...scan, reports: [{ ...report, status: 'available' }] }
  ]);
  ui.fireTimer(1);
  ui.reply(ui.posted('read-twitch-channel')[0], false, ['AQ==']);
  await flushEvents();

  const reads = ui.posted('read-twitch-channel');
  assert.equal(reads.length, 2);
  assert.equal(reads[1].login, login);
  assert.equal(reads[1].background, true);
  assert.equal(ui.readButton.disabled, true);
  assert.match(ui.readResults.innerHTML, /正在同一频道重新取样/);
  ui.reply(reads[1], false, ['Ag==']);
  await flushEvents();

  assert.equal(ui.scanRequests.length, 2);
  assert.equal(ui.readButton.disabled, false);
  assert.match(ui.readResults.innerHTML, /读到 1 条进度，已确认 1 条 · 队列 0 人/);
  assert.equal(ui.posted('read-twitch-channel').length, 2);
});

test('频道采集预留 60 秒等待清理，超时取消后忽略晚到回包', async () => {
  const ui = await launchProgressUi();
  ui.fireTimer(1);
  const [request] = ui.posted('read-twitch-channel');
  ui.fireTimer(60_000);
  await flushEvents();

  assert.deepEqual(ui.posted('cancel-twitch-channel-read').map(message => message.requestId), [request.requestId]);
  assert.equal(ui.readButton.disabled, false);
  assert.match(ui.readResults.innerHTML, /等待 Twitch 直播画面超时/);
  ui.reply(request, false, ['AQ==']);
  await flushEvents();
  assert.equal(ui.scanRequests.length, 0);
  assert.equal(ui.posted('read-twitch-channel').length, 1);
});
