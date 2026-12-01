import { replayDecode, settleDecode } from '../../features/text-motion/text-motion';

/** A decode target's text as the server rendered it (each target holds a single text node). */
export interface RecordedText {
  readonly el: HTMLElement;
  readonly text: string;
}

/** `el`'s text as it is now, as a list of zero or one record: spread it into the list it belongs to. */
export function recordText(el: HTMLElement | null): RecordedText[] {
  return el ? [{ el, text: el.textContent ?? '' }] : [];
}

/** Decodes each text in from blank to its recorded text (`replayDecode`, always with an explicit text). */
export function decodeTexts(texts: readonly RecordedText[], options: { readonly duration?: number; readonly delay?: number }): void {
  texts.forEach(({ el, text }) => replayDecode(el, text, options));
}

/** Writes each text back as recorded, a decode still running on it stopped first. */
export function restoreTexts(texts: readonly RecordedText[]): void {
  texts.forEach(({ el, text }) => {
    settleDecode(el);
    el.textContent = text;
  });
}
