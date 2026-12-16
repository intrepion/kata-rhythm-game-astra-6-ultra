import assert from 'node:assert/strict';
import test from 'node:test';
import { Arena } from '../../src/arena.ts';
import { SLICE_DIRECTIONS } from '../../src/playfield.ts';

function fixture(t) {
  const gradient = { addColorStop() {} };
  const outlines = [];
  const strokes = [];
  const context = new Proxy(
    {
      createLinearGradient: () => gradient,
      createRadialGradient: () => gradient,
      strokeRect(x, y, width, height) {
        outlines.push({ x, y, width, height, color: this.strokeStyle });
      },
      stroke() {
        strokes.push(this.strokeStyle);
      },
    },
    { get: (object, key) => object[key] ?? (() => {}) },
  );
  let resize;
  let observed;
  let disconnected = false;
  const rect = { width: 600, height: 360 };
  const canvas = { getBoundingClientRect: () => rect, getContext: () => context };
  const window = { devicePixelRatio: 3 };
  class Observer {
    constructor(callback) {
      resize = callback;
    }
    observe(element) {
      observed = element;
    }
    disconnect() {
      disconnected = true;
    }
  }
  for (const [key, value] of Object.entries({ window, ResizeObserver: Observer })) {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
  let now = 2000;
  t.mock.method(performance, 'now', () => now);
  const arena = new Arena(canvas);
  assert.equal(observed, canvas);
  const render = (reducedMotion = false) => {
    outlines.length = 0;
    strokes.length = 0;
    arena.render({ time: 3, notes: [], playing: true, preview: false, beat: 1, reducedMotion });
  };
  return {
    canvas,
    window,
    rect,
    resize,
    arena,
    render,
    outlines,
    strokes,
    advance: (ms) => {
      now += ms;
    },
    disconnected: () => disconnected,
  };
}

test('arena keeps the last drawable size while hidden and handles display density changes', (t) => {
  const f = fixture(t);
  assert.deepEqual([f.canvas.width, f.canvas.height], [1200, 720], 'density capped at 2x');
  for (const dim of ['width', 'height']) {
    const current = f.rect[dim];
    f.rect[dim] = 0;
    f.resize();
    assert.deepEqual([f.canvas.width, f.canvas.height], [1200, 720]);
    f.rect[dim] = current;
  }
  f.rect.width = 800;
  f.window.devicePixelRatio = undefined;
  f.resize();
  assert.deepEqual([f.canvas.width, f.canvas.height], [800, 360]);
  f.arena.destroy();
  assert.ok(f.disconnected());
  assert.throws(() => new Arena({ getContext: () => null }), /does not support the game canvas/);
});

test('slice halves match their direction, trails are bounded, and both expire', (t) => {
  const f = fixture(t);
  f.render();
  for (const [direction, { color }] of SLICE_DIRECTIONS.entries()) {
    const note = {
      id: direction,
      lane: direction,
      sliceDirection: direction,
      kind: 'mouse',
      time: 3,
      missed: false,
      hit: false,
    };
    assert.equal(f.arena.hitMouse([note], 3, 300, 180), undefined, 'a point alone is not a swipe');
    f.arena.burst(note, direction === 0 ? 'perfect' : 'good');
    f.render();
    const halves = f.outlines.filter(
      (outline) => outline.color === color && outline.width !== outline.height,
    );
    assert.equal(halves.length, 2);
    if (direction === 1 || direction === 2) {
      assert.ok(halves.every(({ width, height }) => width * 2 === height));
      assert.deepEqual(
        halves.map(({ x }) => x),
        [-halves[0].width, 0],
      );
    } else {
      assert.ok(halves.every(({ width, height }) => height * 2 === width));
      assert.deepEqual(
        halves.map(({ y }) => y),
        [-halves[0].height, 0],
      );
    }
  }
  f.arena.keyFlash(0, 'miss');
  for (let i = 0; i < 50; ++i) f.arena.pointer(200 + i, 230);
  f.render();
  assert.equal(f.strokes.filter((color) => color === '#baf5ff').length, 34, '35 retained points');
  f.advance(190);
  f.render();
  assert.ok(!f.strokes.includes('#baf5ff'));
  assert.equal(f.outlines.filter(({ width, height }) => width !== height).length, 8);
  f.advance(200);
  f.render();
  assert.equal(f.outlines.filter(({ width, height }) => width !== height).length, 0);
  f.arena.destroy();
});
