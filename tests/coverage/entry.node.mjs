import test from 'node:test';
import assert from 'node:assert/strict';
import { createChart, tracks, LEAD_IN } from '../../src/engine.ts';
import { blockDirection, blockGeometry, SLICE_DIRECTIONS } from '../../src/playfield.ts';
test('track settings update the ready arena and restore the volume after unmuting', async () => {
  const saves = new Map(),
    n = new Map(),
    g = { addColorStop() {} },
    listeners = new Map(),
    timers = new Map(),
    started = [];
  let drawn = 0,
    audio,
    tid = 0,
    toast,
    unlock;
  const ctx = new Proxy(
    {
      createLinearGradient: () => g,
      createRadialGradient: () => g,
      fillRect() {
        drawn++;
      },
    },
    {
      get(o, k) {
        return o[k] ?? (() => {});
      },
    },
  );
  class E {
    style = {};
    dataset = {};
    classList = { toggle() {}, add() {}, remove() {} };
    set innerHTML(s) {
      this.html = s;
      this.tracks = [...s.matchAll(/data-track="([^"]+)"/g)].map(([, track]) =>
        Object.assign(new E(), { dataset: { track } }),
      );
    }
    addEventListener(k, v) {
      this['on' + k] = v;
    }
    click() {
      this.onclick?.({ target: this });
    }
    getContext() {
      return ctx;
    }
    getBoundingClientRect() {
      return { left: 0, top: 0, width: 600, height: 360, right: 600, bottom: 360 };
    }
    setAttribute(k, v) {
      (this.attrs ??= {})[k] = v;
    }
    removeAttribute() {}
    toggleAttribute() {}
    showModal() {
      this.open = true;
    }
    close() {
      this.open = false;
    }
    focus() {}
  }
  const $ = (k) => {
    if (!n.has(k)) n.set(k, new E());
    return n.get(k);
  };
  const levels = ['flow', 'chill', 'rush'].map((difficulty) =>
    Object.assign(new E(), { dataset: { difficulty } }),
  );
  const closeHelp = Object.assign(new E(), { closest: () => $('#help-dialog') });
  globalThis.document = {
    hidden: false,
    querySelector: (k) =>
      k === 'dialog[open]'
        ? (['#settings-dialog', '#help-dialog'].map($).find((d) => d.open) ?? null)
        : $(k),
    querySelectorAll: (k) =>
      k === '[data-difficulty]'
        ? levels
        : k === '.close-dialog'
          ? [closeHelp]
          : k.startsWith('[data-track]')
            ? ($('#track-list').tracks ?? [])
            : k === 'dialog'
              ? ['#settings-dialog', '#help-dialog'].map($)
              : [],
    addEventListener: (k, v) => listeners.set(k, v),
  };
  const param = () => ({
    value: 0,
    setTargetAtTime() {},
    setValueAtTime() {},
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
  });
  const node = () => ({
    gain: param(),
    frequency: param(),
    Q: param(),
    delayTime: param(),
    connect() {},
    disconnect() {},
    start(t) {
      started.push(t);
    },
    stop() {},
  });
  class Audio {
    sampleRate = 16;
    currentTime = 4;
    state = 'suspended';
    destination = {};
    constructor() {
      audio = this;
    }
    async resume() {
      if (unlock) await unlock();
      this.state = 'running';
    }
    createGain() {
      return node();
    }
    createDelay() {
      return node();
    }
    createOscillator() {
      return node();
    }
    createBiquadFilter() {
      return node();
    }
    createBufferSource() {
      return node();
    }
    createDynamicsCompressor() {
      return { threshold: {}, knee: {}, ratio: {}, attack: {}, release: {}, connect() {} };
    }
    createBuffer() {
      return { getChannelData: () => new Float32Array(16) };
    }
  }
  globalThis.window = {
    AudioContext: Audio,
    matchMedia: () => ({ matches: false }),
    devicePixelRatio: 1,
    addEventListener: (k, v) => listeners.set(k, v),
    clearTimeout() {},
    setTimeout(f) {
      toast = f;
      return 1;
    },
  };
  globalThis.setInterval = (f) => {
    const id = ++tid;
    timers.set(id, f);
    return id;
  };
  globalThis.clearInterval = (id) => timers.delete(id);
  globalThis.HTMLInputElement = class {};
  globalThis.HTMLSelectElement = class {};
  globalThis.HTMLTextAreaElement = class {};
  globalThis.ResizeObserver = class {
    observe() {}
  };
  globalThis.localStorage = {
    getItem: (k) => saves.get(k) ?? null,
    setItem: (k, v) => saves.set(k, v),
  };
  let frame;
  globalThis.requestAnimationFrame = (fn) => {
    frame = fn;
  };
  saves.set('splitbeat-best-saber-v2', 'null');
  await import('../../src/main.ts');
  const press = (key, overrides = {}) => {
    let prevented = false;
    listeners.get('keydown')({
      key,
      target: new E(),
      preventDefault() {
        prevented = true;
      },
      ...overrides,
    });
    return prevented;
  };
  const initial = $('#now-title').textContent;
  saves.delete('splitbeat-best-saber-v2');
  $('#how-button').click();
  assert.equal($('#help-dialog').open, true);
  assert.equal(press(' '), false, 'modal keeps game shortcuts out');
  assert.equal(timers.size, 0);
  closeHelp.click();
  assert.equal($('#help-dialog').open, false);
  for (const Field of [HTMLInputElement, HTMLSelectElement, HTMLTextAreaElement]) {
    assert.equal(
      press(' ', { target: new Field() }),
      false,
      'form fields retain keyboard behavior',
    );
  }
  assert.equal(press(' ', { repeat: true }), true);
  assert.equal(timers.size, 0);
  assert.equal(press('ArrowLeft'), false, 'ready screen does not intercept lane keys');
  $('#track-list').tracks[1].click();
  assert.notEqual($('#now-title').textContent, initial);
  const bpm = Number($('#now-bpm').textContent);
  $('#practice').onchange({ target: { checked: true } });
  assert.equal(Number($('#now-bpm').textContent), Math.round(bpm * 0.75));
  $('#settings-button').click();
  assert.equal($('#settings-dialog').open, true);
  $('#volume').oninput({ target: { value: '42' } });
  assert.equal($('#volume-output').textContent, '42%');
  $('#sound-button').click();
  assert.equal($('#volume-output').textContent, '0%');
  $('#volume').oninput({ target: { value: '0' } });
  $('#sound-button').click();
  assert.equal($('#volume-output').textContent, '42%');
  $('#timing-offset').oninput({ target: { value: '35' } });
  assert.equal($('#offset-output').textContent, '+35 ms');
  const settings = $('#settings-dialog');
  settings.onclick({ target: new E(), clientX: 40, clientY: 500 });
  assert.equal(settings.open, true, 'a child click is not a backdrop click');
  settings.onclick({ target: settings, clientX: 40, clientY: 40 });
  assert.equal(settings.open, true, 'an inside click must leave settings open');
  settings.onclick({ target: settings, clientX: 40, clientY: 500 });
  assert.equal(settings.open, false, 'backdrop click closes settings');
  $('#reduced-motion').onchange({ target: { checked: true } });
  frame(performance.now() + 100);
  assert.equal($('#arena').width, 600);
  assert.ok(drawn > 0);
  const flush = () => new Promise((resolve) => setImmediate(resolve));
  $('#start-button').click();
  await flush();
  assert.equal($('#mode-label').textContent, 'PRACTICE SESSION');
  assert.equal(timers.size, 1);
  $('#track-list').tracks[0].click();
  assert.notEqual($('#now-title').textContent, initial, 'track cannot change mid-session');
  const currentDifficulty = $('#now-difficulty').textContent;
  levels[1].click();
  assert.equal(
    $('#now-difficulty').textContent,
    currentDifficulty,
    'difficulty cannot change mid-session',
  );
  const t = tracks[1];
  const countIn = 4.045 + 3 - 4 * (60 / (t.bpm * 0.75));
  audio.currentTime = Math.max(4, countIn);
  for (const f of timers.values()) f();
  assert.ok(started.length > 0);
  let now = performance.now();
  frame((now += 100));
  assert.match($('#count-in').textContent, /^[1-3]$/);
  audio.currentTime = 5;
  listeners.get('blur')();
  assert.equal($('#mode-label').textContent, 'TAKING A BREATH');
  assert.equal(timers.size, 0);
  const timer = $('#timer').html;
  audio.currentTime += 10;
  frame((now += 100));
  assert.equal($('#timer').html, timer);
  $('#resume-button').click();
  await flush();
  assert.equal($('#mode-label').textContent, 'PRACTICE SESSION');
  assert.equal(timers.size, 1);
  const track = { ...tracks[1], bpm: tracks[1].bpm * 0.75, duration: tracks[1].duration / 0.75 };
  const first = createChart(track, 'flow').find((x) => x.kind === 'key' || x.type === 'key');
  assert.ok(first);
  // After the 1s pause, epoch is current time minus the saved phase plus 15ms.
  let epoch = audio.currentTime - (1 - 0.045) + 0.015;
  audio.currentTime = epoch + first.time + 0.035;
  for (const f of timers.values()) f();
  frame((now += 100));
  listeners.get('keydown')({
    key: ['a', 's', 'w', 'd'][first.lane],
    target: new E(),
    preventDefault() {},
  });
  assert.ok(Number($('#score').textContent) > 0);
  const afterKey = $('#score').textContent;
  document.hidden = false;
  listeners.get('visibilitychange')();
  assert.equal(timers.size, 1, 'visible document does not pause');
  document.hidden = true;
  listeners.get('visibilitychange')();
  assert.equal($('#mode-label').textContent, 'TAKING A BREATH');
  assert.equal(timers.size, 0);
  document.hidden = false;
  assert.equal(press(' '), true);
  await flush();
  assert.equal($('#mode-label').textContent, 'PRACTICE SESSION');
  assert.equal(timers.size, 1);
  epoch += 0.015;
  const mouse = createChart(track, 'flow').find(
    (n) => n.kind === 'mouse' && n.time > first.time + 0.2,
  );
  assert.ok(mouse);
  audio.currentTime = epoch + mouse.time + 0.035;
  const block = blockGeometry(mouse, mouse.time, 600, 360);
  const v = SLICE_DIRECTIONS[blockDirection(mouse)].vector;
  const a = (d, t) => ({
    clientX: block.x + v.x * d,
    clientY: block.y + v.y * d,
    timeStamp: t,
    button: 0,
    pointerType: 'mouse',
    preventDefault() {},
  });
  const canvas = $('#arena');
  canvas.onpointerenter(a(-80, 100));
  canvas.onpointermove(a(80, 260)); // older than the 120 ms swing envelope
  assert.equal($('#score').textContent, afterKey);
  canvas.onpointermove(a(-80, 270)); // timely but backwards
  assert.equal($('#score').textContent, afterKey);
  canvas.onpointerup({ ...a(-80, 271), pointerType: 'touch' });
  canvas.onpointermove(a(80, 280)); // release cleared stroke history
  assert.equal($('#score').textContent, afterKey);
  canvas.onpointerup({ ...a(-80, 281), pointerType: 'mouse' });
  canvas.onpointerdown({
    ...a(-80, 282),
    button: 2,
    preventDefault() {
      assert.fail('secondary click blocked');
    },
  });
  canvas.onpointerdown(a(-80, 290));
  canvas.onpointermove({ ...a(80, 310), getCoalescedEvents: () => [a(-45, 300), a(80, 310)] });
  assert.ok(
    Number($('#score').textContent) > Number(afterKey),
    'a valid coalesced swipe earns points',
  );
  canvas.onpointerleave();

  audio.currentTime = epoch + track.duration + LEAD_IN + 1;
  frame((now += 100));
  assert.match($('#result-kicker').textContent, /PRACTICE COMPLETE/);
  assert.equal($('#progress-fill').style.width, '100%');
  assert.equal(timers.size, 0);
  $('#back-button').click();
  assert.equal($('#mode-label').textContent, 'FIND YOUR FLOW');
  assert.equal(saves.size, 0, 'practice result is not a personal best');
  $('#practice').onchange({ target: { checked: false } });
  $('#timing-offset').oninput({ target: { value: '0' } });
  $('#reduced-motion').onchange({ target: { checked: false } });
  const normal = tracks[1];
  const normalEpoch = audio.currentTime + 0.045;
  $('#start-button').click();
  await flush();
  assert.equal($('#mode-label').textContent, 'IN THE FLOW');
  const normalFirst = createChart(normal, 'flow').find((n) => n.kind === 'key');
  assert.equal(press(['a', 's', 'w', 'd'][normalFirst.lane]), true);
  assert.equal(Number($('#score').textContent), 0, 'early press never scores');
  audio.currentTime = normalEpoch + normalFirst.time + 0.1;
  frame((now += 100));
  const key = { key: ['a', 's', 'w', 'd'][normalFirst.lane], target: new E(), preventDefault() {} };
  listeners.get('keydown')({ ...key, repeat: true });
  assert.equal(Number($('#score').textContent), 0);
  listeners.get('keydown')({ ...key, ctrlKey: true });
  assert.equal(Number($('#score').textContent), 0);
  listeners.get('keydown')(key);
  assert.equal($('#judgment').textContent, 'GOOD');
  assert.ok(Number($('#score').textContent) > 0);
  audio.currentTime = normalEpoch + normal.duration + LEAD_IN + 1;
  frame((now += 100));
  assert.equal($('#result-kicker').textContent, 'A NEW PERSONAL BEST');
  const score = JSON.parse(saves.get('splitbeat-best-saber-v2'))[normal.id + '-flow'];
  assert.ok(score > 0);
  $('#replay-button').click();
  await flush();
  audio.currentTime += normal.duration + LEAD_IN + 2;
  frame((now += 100));
  assert.equal($('#result-kicker').textContent, 'SESSION COMPLETE');
  assert.equal(JSON.parse(saves.get('splitbeat-best-saber-v2'))[normal.id + '-flow'], score);
  levels[0].click();
  assert.equal(
    $('#mode-label').textContent,
    'FIND YOUR FLOW',
    'choosing difficulty dismisses results',
  );
  assert.equal(levels[0].attrs['aria-pressed'], 'true');
  assert.equal(levels[1].attrs['aria-pressed'], 'false');
  $('#arena-shell').requestFullscreen = async () => {
    document.fullscreenElement = $('#arena-shell');
  };
  document.exitFullscreen = async () => {
    document.fullscreenElement = null;
  };
  await $('#fullscreen-button').onclick();
  assert.equal(document.fullscreenElement, $('#arena-shell'));
  await $('#fullscreen-button').onclick();
  assert.equal(document.fullscreenElement, null);
  $('#arena-shell').requestFullscreen = async () => {
    throw new Error('fullscreen not allowed');
  };
  await $('#fullscreen-button').onclick();
  assert.match($('#toast').textContent, /Fullscreen is unavailable/);
  toast();
  $('#track-list').tracks[0].click();
  assert.equal($('#now-title').textContent, tracks[0].title);
  assert.equal($('#mode-label').textContent, 'FIND YOUR FLOW');
  assert.equal(press(' '), true);
  await flush();
  assert.equal($('#mode-label').textContent, 'IN THE FLOW');
  assert.equal(press(' '), true);
  assert.equal($('#mode-label').textContent, 'TAKING A BREATH');
  await $('#pause-button').onclick();
  await flush();
  assert.equal($('#mode-label').textContent, 'IN THE FLOW');
  assert.equal(press('r', { repeat: true }), false, 'holding restart does not retrigger it');
  assert.equal(press('R'), true);
  await flush();
  assert.equal(timers.size, 1, 'restart replaces the old scheduler');
  $('#pause-button').click();
  assert.equal($('#mode-label').textContent, 'TAKING A BREATH');
  audio.state = 'suspended';
  unlock = async () => {
    throw new Error('device refused to resume');
  };
  await $('#resume-button').onclick();
  assert.match($('#toast').textContent, /Could not resume audio/);
  assert.equal(timers.size, 0);
  unlock = undefined;
  document.hidden = true;
  await $('#resume-button').onclick();
  assert.equal(timers.size, 0, 'cannot resume in a hidden tab');
  document.hidden = false;
  $('#leave-paused').click();
  assert.equal($('#mode-label').textContent, 'FIND YOUR FLOW');
  assert.equal(timers.size, 0);
  const originalError = console.error;
  try {
    const errors = [];
    console.error = (error) => errors.push(error);
    let reject;
    audio.state = 'suspended';
    unlock = () =>
      new Promise((_, fail) => {
        reject = fail;
      });
    const pending = $('#start-button').onclick();
    await $('#start-button').onclick();
    reject(new Error('device disabled'));
    await pending;
    assert.equal(errors.length, 1);
    assert.match($('#toast').textContent, /Audio could not start/);
    assert.equal(timers.size, 0);
  } finally {
    console.error = originalError;
    unlock = undefined;
  }
  document.hidden = true;
  await $('#start-button').onclick();
  assert.equal(timers.size, 0, 'starting in a hidden document cannot play music');
  document.hidden = false;
  await $('#resume-button').onclick();
  assert.equal(timers.size, 1);
  press('Escape');
  assert.equal($('#mode-label').textContent, 'TAKING A BREATH');
  let allowUnlock;
  audio.state = 'suspended';
  unlock = () =>
    new Promise((resolve) => {
      allowUnlock = resolve;
    });
  const abandoned = $('#restart-paused').onclick();
  await $('#resume-button').onclick();
  $('#leave-paused').click();
  allowUnlock();
  await abandoned;
  assert.equal(timers.size, 0, 'a canceled restart cannot revive the session');
  unlock = undefined;
  await $('#start-button').onclick();
  audio.currentTime += normal.duration + LEAD_IN + 2;
  frame((now += 100));
  assert.match($('#result-kicker').textContent, /COMPLETE/);
  $('#practice').onchange({ target: { checked: true } });
  assert.equal(
    $('#mode-label').textContent,
    'FIND YOUR FLOW',
    'changing practice dismisses results',
  );
  assert.equal(timers.size, 0);
});
