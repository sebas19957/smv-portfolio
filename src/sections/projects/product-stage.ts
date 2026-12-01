import type { Dispose } from '../../shared/lib/dispose';
import { keepStyleAttributes } from '../../shared/lib/inline-style';
import { present } from '../../shared/lib/present';
import { createWriteMemo } from '../../shared/lib/write-memo';
import { ownIn, pruneFinished } from '../../shared/motion/detached-context';
import gsap, { EASE } from '../../shared/motion/gsap';
import { ANNOTATE, assembleSchedule, CALLOUTS, CORNERS, DROP, EXPLODE, GATHER, LEAVE, SELECT } from './assemble';
import {
  callouts,
  collapsedZ,
  explodedZ,
  leaderLines,
  plateOutline,
  REST,
  sceneOrigin,
  type Angles,
  type PlateSize,
  type Point,
  type Segment,
  type Size,
} from './exploded-geometry';
import { decodeTexts, recordText, restoreTexts } from './recorded-text';

export interface ProductStage {
  /** Entered and not yet fully exited: `render` draws it. For tests and inspection; the scene does not read it. */
  readonly visible: boolean;
  /** The live origin of the stack, px in the stage (the floor follows it). */
  readonly origin: Point;
  /** From the scene's measure; re-lays a visible, idle stage at once. */
  setGeometry(stage: Size, plate: PlateSize): void;
  /**
   * Opens the gap above `plate` (`explodedZ` with that plate) and marks it with `data-xv-selected`
   * (plate, callout, callout line and dot). A hidden or leaving stage, or one whose assemble has not
   * reached its explode yet, only records it: the next explode goes there. Out-of-range plates are ignored.
   */
  select(plate: number, options?: { readonly instant?: boolean }): void;
  /** The assemble (`assembleSchedule`): drop, gather, explode, corners, annotations, callout decodes. */
  enter(direction: 1 | -1, handoff: boolean): gsap.core.Timeline;
  /**
   * Collapses, sinks and fades the stack from where it is; then `visible` is false and `onDone` runs.
   * `progress(1)` on the returned timeline finishes it at once; an `enter` before it ends cancels it
   * (`onDone` never runs).
   */
  exit(direction: 1 | -1, onDone: () => void): gsap.core.Timeline;
  /** Draws the stack at `angles` (per frame; skipped while hidden). Writes only what changed. */
  render(angles: Angles): void;
  /**
   * Kills the stage's tweens, forgets them in `ctx` (so a later `ctx.revert()` writes nothing back),
   * clears what `render`, `select` and `setGeometry` wrote and writes the callout texts back. The
   * stage is done after it.
   */
  readonly dispose: Dispose;
}

interface StagePlate {
  readonly el: HTMLElement;
  /** The face and both edges: plate opacity goes here, never on the plate (it would flatten the 3D). */
  readonly leaves: readonly HTMLElement[];
  readonly line: SVGElement | null;
  readonly dot: SVGElement | null;
  readonly callout: HTMLElement | null;
  /** Separate proxies, so `overwrite: true` on the z family never kills the opacity one. */
  readonly z: { v: number };
  readonly op: { v: number };
}

type Phase = 'idle' | 'enter' | 'exit';

const SELECTED = 'data-xv-selected';
const SEGMENT = ['x1', 'y1', 'x2', 'y2'] as const;

/** Opacity as written: three decimals. */
const opacity = (value: number) => String(Math.round(value * 1000) / 1000);

/**
 * One product's exploded stack in the pinned scene (markup in `ExplodedScene.astro`): the plates in
 * the axonometric layer, the leader and callout lines, and the callouts. `enter` assembles it, `exit`
 * takes it away, `select` opens the gap above a plate, and `render` draws the proxies each frame.
 * Every tween is recorded in `ctx` (the scene's detached context) through `ownIn`, and the stage
 * forgets the finished ones at each activation (`pruneFinished`).
 */
export function createProductStage(product: HTMLElement, ctx: gsap.Context): ProductStage {
  const own = ownIn(ctx);
  const q = <E extends Element = HTMLElement>(selector: string) => product.querySelector<E>(selector);
  const qa = <E extends Element = HTMLElement>(selector: string, scope: ParentNode = product) => [...scope.querySelectorAll<E>(selector)];

  const axo = q('[data-xv-axo]');
  const svg = q<SVGSVGElement>('[data-xv-lines]');
  const layer = q('[data-xv-callouts]');
  const leaders = qa<SVGElement>('[data-xv-leader]');
  const plates: StagePlate[] = qa('[data-xv-axo] > [data-xv-plate]').map((el, j) => ({
    el,
    leaves: qa('[data-xv-face], [data-xv-edge]', el),
    line: q<SVGElement>(`[data-xv-call-line="${j}"]`),
    dot: q<SVGElement>(`[data-xv-call-dot="${j}"]`),
    callout: q(`[data-xv-callout="${j}"]`),
    z: { v: 0 },
    op: { v: 1 },
  }));
  const n = plates.length;
  const corners = plates.flatMap((plate) => qa('[data-xv-corner]', plate.el));
  const calloutBoxes = plates.flatMap(({ callout }) => (callout ? [callout] : []));
  // Decode targets hold one text node each: the tag and sub texts, recorded as the server rendered them.
  const tags = plates.map(({ callout }) => recordText(callout?.querySelector<HTMLElement>('[data-xv-call-tag]') ?? null));
  const subs = plates.map(({ callout }) => recordText(callout?.querySelector<HTMLElement>('[data-xv-call-sub]') ?? null));
  const texts = [...tags.flat(), ...subs.flat()];

  const zProxies = plates.map((plate) => plate.z);
  const opProxies = plates.map((plate) => plate.op);
  /** The origin and the annotation fade have proxies of their own too. */
  const org = { x: 0, y: 0 };
  const ann = { v: 0 };
  const proxies = [...zProxies, ...opProxies, org, ann];

  // Everything the stage writes, as the server rendered it.
  const restoreStyles = keepStyleAttributes(
    [axo, layer, ...plates.flatMap((plate) => [plate.el, ...plate.leaves]), ...corners, ...calloutBoxes].filter(present),
  );
  const restoreAttributes = keepAttributes([
    [svg ? [svg] : [], ['style', 'width', 'height', 'viewBox']],
    [leaders, SEGMENT],
    [plates.flatMap(({ line }) => (line ? [line] : [])), [...SEGMENT, SELECTED]],
    [plates.flatMap(({ dot }) => (dot ? [dot] : [])), ['cx', 'cy', SELECTED]],
    [[...plates.map(({ el }) => el), ...calloutBoxes], [SELECTED]],
  ]);

  let stage: Size = { width: 0, height: 0 };
  let size: PlateSize = { width: 0, height: 0, rise: 0 };
  let selected = 0;
  let visible = false;
  let phase: Phase = 'idle';
  let tl: gsap.core.Timeline | null = null;
  /** Timeline time the running assemble explodes at: until then a selection only needs recording. */
  let explodeAt = 0;
  /** The geometry changed after the running assemble's explode read it: re-lay when it ends. */
  let stale = false;
  let alive = true;
  let lastAngles: Angles | null = null;

  // ---------- Writes: a frame touches the DOM only where a value changed ----------
  const memo = createWriteMemo();
  const { changed } = memo;
  const setStyle = (el: HTMLElement | SVGElement, prop: string, value: string) => {
    if (!changed(el, prop, value)) return;
    if (value === '') el.style.removeProperty(prop);
    else el.style.setProperty(prop, value);
  };
  const setAttr = (el: Element, name: string, value: string) => {
    if (changed(el, `@${name}`, value)) el.setAttribute(name, value);
  };
  const setSegment = (el: Element, segment: Segment) => {
    SEGMENT.forEach((name) => setAttr(el, name, segment[name].toFixed(1)));
  };

  const inRange = (plate: number) => Number.isInteger(plate) && plate >= 0 && plate < n;
  const explodedTargets = () => explodedZ(n, selected, stage.height, size.rise);

  function mark(plate: number): void {
    plates.forEach(({ el, line, dot, callout }, j) => {
      for (const node of [el, line, dot, callout]) {
        if (!node) continue;
        if (j === plate) node.setAttribute(SELECTED, '');
        else node.removeAttribute(SELECTED);
      }
    });
  }

  /** Moves the stack to the selection's exploded layout: at once, or over `SELECT.duration`. */
  function layout(instant: boolean): void {
    stale = false;
    const zs = explodedTargets();
    const origin = sceneOrigin(zs, stage);
    if (instant) {
      gsap.killTweensOf([...zProxies, org]);
      plates.forEach((plate, i) => (plate.z.v = zs[i]));
      org.x = origin.x;
      org.y = origin.y;
      return;
    }
    pruneFinished(ctx);
    own(() => {
      // `overwrite: true`: the last selection wins over a re-layout or an explode still running.
      gsap.to(zProxies, { v: (i: number) => zs[i], duration: SELECT.duration, ease: EASE.inOut, overwrite: true });
      gsap.to(org, { x: origin.x, y: origin.y, duration: SELECT.duration, ease: EASE.inOut, overwrite: true });
    });
  }

  function render(angles: Angles): void {
    if (!alive || !visible) return;
    lastAngles = angles;
    if (axo) {
      // Angles at 4 decimals (radians): 2 would step the view by about 0.6° while it chases its target.
      setStyle(axo, 'transform', `translate3d(${org.x.toFixed(2)}px, ${org.y.toFixed(2)}px, 0) rotateX(${angles.tilt.toFixed(4)}rad) rotateZ(${angles.turn.toFixed(4)}rad)`);
    }
    const left = -size.width / 2;
    const top = -size.height / 2;
    for (const plate of plates) {
      setStyle(plate.el, 'transform', `translate3d(${left}px, ${top}px, ${plate.z.v.toFixed(2)}px)`);
      const value = opacity(plate.op.v);
      if (changed(plate.el, 'leaves', value)) plate.leaves.forEach((leaf) => leaf.style.setProperty('opacity', value));
    }
    if (ann.v > 0.001) {
      const zs = plates.map((plate) => plate.z.v);
      const outline = plateOutline(size, angles);
      leaderLines(zs, outline, org, angles.tilt).forEach((segment, k) => {
        const leader = leaders[k];
        if (leader) setSegment(leader, segment);
      });
      callouts(zs, outline, org, angles.tilt).forEach(({ dot, line, box }, j) => {
        const plate = plates[j];
        if (plate.line) setSegment(plate.line, line);
        if (plate.dot) {
          setAttr(plate.dot, 'cx', dot.x.toFixed(1));
          setAttr(plate.dot, 'cy', dot.y.toFixed(1));
        }
        if (plate.callout) setStyle(plate.callout, 'transform', `translate3d(${box.x.toFixed(1)}px, ${box.y.toFixed(1)}px, 0)`);
      });
    }
    const fade = opacity(ann.v);
    if (svg) setStyle(svg, 'opacity', fade);
    if (layer) {
      setStyle(layer, 'opacity', fade);
      setStyle(layer, 'visibility', ann.v > 0.02 ? '' : 'hidden');
    }
  }

  function enter(direction: 1 | -1, handoff: boolean): gsap.core.Timeline {
    pruneFinished(ctx);
    tl?.kill();
    const s = assembleSchedule(n, direction, handoff);
    const zc = collapsedZ(n);
    const fresh = !visible;
    visible = true;
    phase = 'enter';
    explodeAt = s.explodeAt;
    stale = false;
    mark(selected);
    let timeline!: gsap.core.Timeline;
    own(() => {
      // A selection still re-laying, or a cancelled exit's tweens: the assemble starts from here.
      gsap.killTweensOf(proxies);
      if (fresh) {
        plates.forEach((plate, i) => {
          plate.z.v = zc[i] + direction * DROP.lift;
          plate.op.v = 0;
        });
        Object.assign(org, sceneOrigin(zc, stage));
        ann.v = 0;
        gsap.set(corners, { rotation: 90, scale: 0 });
        texts.forEach(({ el }) => {
          gsap.killTweensOf(el);
          el.textContent = '';
        });
      }
      timeline = gsap.timeline({
        onComplete: () => {
          if (tl !== timeline) return;
          tl = null;
          phase = 'idle';
          if (stale) layout(true);
        },
      });
      plates.forEach((plate, i) => {
        timeline.to(plate.z, { v: zc[i], duration: DROP.duration, ease: EASE.out }, s.drops[i]);
        timeline.to(plate.op, { v: 1, duration: DROP.fade, ease: 'none' }, s.drops[i]);
      });
      timeline.to(org, { ...sceneOrigin(zc, stage), duration: GATHER, ease: EASE.out }, s.start);
      // Function values: the explode reads the selection and the geometry when it starts, so a
      // selection made during the drop (or a deep link before the enter) explodes there directly.
      timeline.to(zProxies, { v: (i: number) => explodedTargets()[i], duration: EXPLODE.duration, ease: EASE.inOut }, s.explodeAt);
      timeline.to(
        org,
        {
          x: () => sceneOrigin(explodedTargets(), stage).x,
          y: () => sceneOrigin(explodedTargets(), stage).y,
          duration: EXPLODE.duration,
          ease: EASE.inOut,
        },
        s.explodeAt,
      );
      timeline.to(
        corners,
        { rotation: 0, scale: 1, duration: CORNERS.duration, ease: EASE.out, stagger: { amount: CORNERS.spread } },
        s.explodeAt + CORNERS.delay,
      );
      timeline.to(ann, { v: 1, duration: ANNOTATE.duration, ease: 'none' }, s.explodeAt + ANNOTATE.delay);
      s.calloutAt.forEach((at, j) => {
        timeline.call(
          () =>
            own(() => {
              decodeTexts(tags[j], { duration: CALLOUTS.tag });
              decodeTexts(subs[j], { duration: CALLOUTS.sub, delay: CALLOUTS.subDelay });
            }),
          [],
          at,
        );
      });
    });
    tl = timeline;
    // Draw the start state now (the plates at opacity 0), not one frame late.
    if (fresh) render(lastAngles ?? REST);
    return timeline;
  }

  function exit(direction: 1 | -1, onDone: () => void): gsap.core.Timeline {
    pruneFinished(ctx);
    tl?.kill();
    phase = 'exit';
    stale = false;
    const zc = collapsedZ(n);
    const collapsed = sceneOrigin(zc, stage);
    let timeline!: gsap.core.Timeline;
    own(() => {
      // A selection still re-laying: the exit starts where the plates are.
      gsap.killTweensOf(proxies);
      timeline = gsap.timeline({
        onComplete: () => {
          if (tl !== timeline) return;
          tl = null;
          phase = 'idle';
          visible = false;
          onDone();
        },
      });
      timeline.to(ann, { v: 0, duration: LEAVE.annotate, ease: 'none' }, 0);
      timeline.to(zProxies, { v: (i: number) => zc[i], duration: LEAVE.collapse, ease: EASE.inOut }, 0);
      timeline.to(org, { ...collapsed, duration: LEAVE.collapse, ease: EASE.inOut }, 0);
      timeline.to(
        zProxies,
        {
          v: (i: number) => zc[i] - direction * LEAVE.sinkLift,
          duration: LEAVE.sink,
          ease: EASE.in,
          stagger: { each: LEAVE.sinkStagger, from: direction > 0 ? 'end' : 'start' },
        },
        LEAVE.sinkAt,
      );
      timeline.to(opProxies, { v: 0, duration: LEAVE.fade, ease: 'none' }, LEAVE.fadeAt);
    });
    tl = timeline;
    return timeline;
  }

  function select(plate: number, options: { readonly instant?: boolean } = {}): void {
    if (!alive || !inRange(plate)) return;
    const instant = options.instant === true;
    const same = plate === selected;
    selected = plate;
    mark(plate);
    // Hidden or leaving: the next enter explodes to it. Assembling: the explode has not read it yet.
    if (!visible || phase === 'exit') return;
    if (phase === 'enter' && tl !== null && tl.time() < explodeAt) return;
    if (same && !instant) return;
    layout(instant);
  }

  function setGeometry(next: Size, plate: PlateSize): void {
    if (!alive) return;
    stage = next;
    size = plate;
    if (svg) {
      setAttr(svg, 'width', String(next.width));
      setAttr(svg, 'height', String(next.height));
      setAttr(svg, 'viewBox', `0 0 ${next.width} ${next.height}`);
    }
    if (!visible) return;
    if (phase === 'idle') layout(true);
    else if (phase === 'enter' && tl !== null && tl.time() >= explodeAt) stale = true;
  }

  return {
    get visible() {
      return visible;
    },
    origin: org,
    setGeometry,
    select,
    enter,
    exit,
    render,
    dispose() {
      alive = false;
      tl?.kill();
      tl = null;
      gsap.killTweensOf([...proxies, ...corners]);
      restoreTexts(texts);
      // Killed now, so forget them: reverted after this, their tweens would write back their start
      // states (a decode's empty text, the corners' quarter turn) over what is restored here.
      pruneFinished(ctx);
      // clearProps also makes GSAP forget the transforms it parsed; outside every context, so no
      // context records (and later reverts) the clearing.
      const turned = corners.filter((el) => el.style.transform !== '');
      if (turned.length) ctx.ignore(() => gsap.set(turned, { clearProps: 'transform' }));
      restoreStyles();
      restoreAttributes();
      memo.reset();
      visible = false;
      phase = 'idle';
      selected = 0;
      stale = false;
      lastAngles = null;
    },
  };
}

/**
 * Records the attributes `names` of each element group as the server rendered them; the returned
 * function writes them back verbatim and removes the ones that were absent.
 */
function keepAttributes(groups: ReadonlyArray<readonly [readonly Element[], readonly string[]]>): () => void {
  const kept = groups.flatMap(([elements, names]) => elements.flatMap((el) => names.map((name) => [el, name, el.getAttribute(name)] as const)));
  return () => {
    for (const [el, name, value] of kept) {
      // Reading first: Chrome syncs a style attribute from CSSOM edits lazily (see `inline-style.ts`).
      if (value === null) {
        if (el.hasAttribute(name)) el.removeAttribute(name);
      } else el.setAttribute(name, value);
    }
  };
}
