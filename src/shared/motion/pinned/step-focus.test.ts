// @vitest-environment happy-dom
import { expect, it } from 'vitest';
import { stepOfTarget } from './step-focus';

document.body.innerHTML = `<div id="root"><div data-pin-step="2"><a id="deep" href="#"><span id="inner">x</span></a></div><p id="loose">y</p></div><p id="out" data-pin-step="5">z</p>`;
const root = document.getElementById('root')!;

it('finds the nearest step inside the root', () => expect(stepOfTarget(document.getElementById('inner'), root)).toBe(2));
it('is -1 outside any step', () => expect(stepOfTarget(document.getElementById('loose'), root)).toBe(-1));
it('ignores steps outside the root', () => expect(stepOfTarget(document.getElementById('out'), root)).toBe(-1));
it('ignores non-elements', () => {
  expect(stepOfTarget(null, root)).toBe(-1);
  expect(stepOfTarget(window, root)).toBe(-1);
});
