// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { detachedContext, ownIn, pruneFinished } from './detached-context';
import gsap, { ScrollTrigger } from './gsap';

describe('detachedContext and ownIn', () => {
  let el: HTMLElement;
  const contexts: gsap.Context[] = [];
  const track = (ctx: gsap.Context) => (contexts.push(ctx), ctx);

  beforeEach(() => {
    document.body.innerHTML = '<div></div>';
    el = document.querySelector('div')!;
  });

  afterEach(() => {
    contexts.splice(0).forEach((ctx) => ctx.revert());
    document.body.innerHTML = '';
  });

  it('is not nested in a context recording when it is created: an outer revert leaves it intact', () => {
    let ctx!: gsap.Context;
    const outer = track(
      gsap.context(() => {
        ctx = track(detachedContext(el));
      }),
    );
    ctx.add(() => gsap.set(el, { x: 10 }));
    outer.revert();
    expect(el.style.transform).not.toBe('');
    ctx.revert();
    expect(el.style.transform).toBe('');
  });

  it('records through ownIn into the detached context even while an outer context is recording', () => {
    const ctx = track(detachedContext(el));
    const outer = track(gsap.context(() => ownIn(ctx)(() => gsap.set(el, { x: 10 }))));
    outer.revert();
    expect(el.style.transform).not.toBe(''); // the outer context did not record it
    ctx.revert();
    expect(el.style.transform).toBe(''); // the detached one did
  });

  it('reverts a gsap.set made through ownIn', () => {
    const ctx = track(detachedContext(el));
    ownIn(ctx)(() => gsap.set(el, { x: 10 }));
    expect(el.style.transform).not.toBe('');
    ctx.revert();
    expect(el.style.transform).toBe('');
  });
});

describe('pruneFinished', () => {
  let ctx: gsap.Context;

  afterEach(() => {
    ctx.revert();
    document.body.innerHTML = '';
  });

  it('drops finished, killed and overwritten animations; keeps running, delayed and paused ones and ScrollTriggers', () => {
    document.body.innerHTML = Array.from({ length: 8 }, () => '<i></i>').join('');
    const [a, b, c, d, e, f, g, h] = [...document.querySelectorAll('i')];
    ctx = detachedContext(document.body);
    const names = new Map<unknown, string>();
    const name = <T>(label: string, entry: T): T => (names.set(entry, label), entry);
    let finished!: gsap.core.Tween;
    let killed!: gsap.core.Tween;
    let timeline!: gsap.core.Timeline;
    let running!: gsap.core.Tween;
    ownIn(ctx)(() => {
      finished = name('finished', gsap.to(a, { x: 10, duration: 1 }));
      killed = name('killed', gsap.to(b, { x: 10, duration: 1 }));
      name('overwritten', gsap.to(c, { x: 10, duration: 1 }));
      name('overwriting', gsap.to(c, { x: 20, duration: 1, overwrite: true }));
      timeline = name('finished timeline', gsap.timeline());
      timeline.to(d, { x: 10, duration: 1 });
      name('child of a finished timeline', timeline.getChildren()[0]);
      running = name('running', gsap.to(e, { x: 10, duration: 1 }));
      name('delayed', gsap.to(f, { x: 10, duration: 1, delay: 5 }));
      name('paused', gsap.to(g, { x: 10, duration: 1, paused: true }));
      name('trigger', ScrollTrigger.create({ trigger: h }));
    });
    finished.progress(1);
    killed.kill();
    timeline.progress(1);
    running.progress(0.5);

    pruneFinished(ctx);

    const kept = (ctx.data as unknown[]).map((entry) => names.get(entry) ?? 'unnamed');
    expect(kept).toEqual(['overwriting', 'running', 'delayed', 'paused', 'trigger']);
  });
});
