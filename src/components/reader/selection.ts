"use client";

import { cleanSelection, normalizeWord } from "@/lib/normalize";
import { tokenize } from "@/lib/lexicon";
import { extractSentence } from "@/lib/text";

export type DetectedSelection = {
  pageNumber: number;
  word: string;
  normalizedWord: string;
  sentence: string | null;
  /** Seçimin ekrandaki dikdörtgeni (viewport koordinatları) */
  rect: DOMRect;
};

function closestTextLayer(node: Node | null): HTMLElement | null {
  const el = node instanceof Element ? node : node?.parentElement;
  return (el?.closest(".textLayer") as HTMLElement | null) ?? null;
}

/**
 * Metin katmanındaki tüm metni tek dizgeye çevirir ve her metin düğümünün başlangıç
 * konumunu kaydeder. pdf.js satır sonlarını <br> ile işaretler; bunlar boşluk sayılır.
 */
function buildLayerText(layer: HTMLElement) {
  const offsets = new Map<Node, number>();
  const textNodes: Text[] = [];
  let text = "";
  const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === Node.TEXT_NODE) {
      offsets.set(node, text.length);
      textNodes.push(node as Text);
      text += (node as Text).data;
    } else if ((node as Element).tagName === "BR") {
      text += "\n";
    }
  }
  return { text, offsets, textNodes };
}

/** Range sınırını (container, offset) katman metnindeki karakter konumuna çevirir. */
function boundaryToIndex(
  container: Node,
  offset: number,
  layer: { text: string; offsets: Map<Node, number>; textNodes: Text[] },
): number {
  if (container.nodeType === Node.TEXT_NODE) {
    return (layer.offsets.get(container) ?? 0) + offset;
  }
  // Eleman sınırı: o noktadan sonraki ilk metin düğümünün başı
  const marker = container.childNodes[offset] ?? null;
  if (!marker) {
    // Elemanın sonu: içindeki son metin düğümünün sonu
    const inside = layer.textNodes.filter((t) => container.contains(t));
    const last = inside[inside.length - 1];
    return last ? (layer.offsets.get(last) ?? 0) + last.data.length : layer.text.length;
  }
  const next = layer.textNodes.find(
    (t) => marker === t || marker.contains(t) || marker.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING,
  );
  return next ? (layer.offsets.get(next) ?? 0) : layer.text.length;
}

/**
 * Geçerli tarayıcı seçimini okur. Seçim tek bir PDF sayfasının metin katmanında değilse
 * veya geçerli bir kelime içermiyorsa null döner.
 */
export function detectSelection(): DetectedSelection | null {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;

  const range = sel.getRangeAt(0);
  const layer = closestTextLayer(range.startContainer);
  if (!layer || layer !== closestTextLayer(range.endContainer)) return null;

  const pageNumber = Number(layer.dataset.pageNumber);
  if (!Number.isInteger(pageNumber) || pageNumber < 1) return null;

  const raw = sel.toString();
  const word = cleanSelection(raw);
  const normalizedWord = normalizeWord(raw);
  if (!word || !normalizedWord) return null;

  const layerText = buildLayerText(layer);
  let start = boundaryToIndex(range.startContainer, range.startOffset, layerText);
  let end = boundaryToIndex(range.endContainer, range.endOffset, layerText);
  // Seçime taşan kenar noktalaması/boşluk cümle aramasını yanıltmasın (". Although " → "Although")
  const selectedText = layerText.text.slice(start, end);
  start += selectedText.match(/^[^\p{L}\p{N}]*/u)?.[0].length ?? 0;
  end -= selectedText.match(/[^\p{L}\p{N}]*$/u)?.[0].length ?? 0;
  const sentence = end > start ? extractSentence(layerText.text, start, end) : null;

  return { pageNumber, word, normalizedWord, sentence, rect: range.getBoundingClientRect() };
}

/** Ekrandaki noktanın altındaki metin konumu (tarayıcıya göre iki farklı API). */
function caretAt(x: number, y: number): { node: Node; offset: number } | null {
  const doc = document as Document & {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
  };
  const pos = doc.caretPositionFromPoint?.(x, y);
  if (pos) return { node: pos.offsetNode, offset: pos.offset };
  const range = doc.caretRangeFromPoint?.(x, y);
  return range ? { node: range.startContainer, offset: range.startOffset } : null;
}

/**
 * Tek tıklamayla kelime seçimi: tıklanan noktadaki kelimeyi bulup tarayıcı seçimi yapar.
 * Metin katmanının dışındaysa ya da kelime yoksa false döner.
 */
export function selectWordAt(x: number, y: number): boolean {
  const caret = caretAt(x, y);
  if (!caret || caret.node.nodeType !== Node.TEXT_NODE || !closestTextLayer(caret.node)) return false;
  const text = (caret.node as Text).data;
  const tokens = tokenize(text);
  const hit =
    tokens.find((t) => caret.offset >= t.start && caret.offset < t.end) ?? tokens.find((t) => caret.offset === t.end);
  if (!hit) return false;
  const range = document.createRange();
  range.setStart(caret.node, hit.start);
  range.setEnd(caret.node, hit.end);
  const sel = window.getSelection();
  if (!sel) return false;
  sel.removeAllRanges();
  sel.addRange(range);
  return true;
}
