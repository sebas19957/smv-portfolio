import gsap from './gsap';

/**
 * One context per pinned mount, kept out of the caller's matchMedia context (built while that one
 * records). Nested, the outer revert would revert its tweens a second time after their own revert
 * and leave start states (opacity 0) on the static layout; detached, `dispose` reverts them once.
 */
export function detachedContext(scope: Element): gsap.Context {
  let ctx: gsap.Context | null = null;
  const create = () => {
    ctx = gsap.context(() => {}, scope);
  };
  const recording = gsap.context(); // without a function: the context being recorded into, if any
  if (recording) recording.ignore(create);
  else create();
  return ctx!;
}

/**
 * Records what `build` creates into `ctx`, even while another context is recording (a scene's
 * `render` and `measure` run with the matchMedia context current): `ignore` keeps `ctx` from being
 * nested into that one.
 */
export function ownIn(ctx: gsap.Context): (build: () => void) => void {
  return (build) => ctx.ignore(() => ctx.add(build));
}

/** Whether `animation` still hangs from the global timeline, i.e. can still render. */
function isLive(animation: gsap.core.Animation): boolean {
  let top = animation;
  while (top.parent) top = top.parent;
  return top === gsap.globalTimeline;
}

/**
 * Forgets the animations `ctx` recorded that can no longer render: finished, killed or overwritten
 * ones (detached from the global timeline) and the children of finished timelines. Running, delayed
 * and paused animations stay, and so does every other entry (ScrollTriggers, nested contexts). A
 * context that records on every scroll step (a pinned scene) calls it before recording more, so it
 * does not grow for the whole session. What the forgotten animations wrote is no longer reverted
 * with `ctx`: the owner clears those properties on dispose.
 */
export function pruneFinished(ctx: gsap.Context): void {
  const data = ctx.data as unknown[];
  for (let i = data.length - 1; i >= 0; i--) {
    const entry = data[i];
    if (entry instanceof gsap.core.Animation && !isLive(entry)) data.splice(i, 1);
  }
}
