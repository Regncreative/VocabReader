"use client";

import { findInLexicon, highlightAlpha, tokenize } from "@/lib/lexicon";

/**
 * pdf.js metin katmanındaki sözlük kelimelerini <mark> ile sarar. Opaklık görülme sayısına göre
 * azalır (bkz. highlightAlpha); 500+ kez görülen kelime vurgulanmaz. İşlem tekrarlanabilir:
 * önce eski işaretler kaldırılır. Metin düğümleri bölünse de seçim/cümle bulma etkilenmez
 * (metin aynı kalır, yalnızca satır içi öğe eklenir).
 */
export function applyHighlights(root: HTMLElement, lexicon: ReadonlyMap<string, number>) {
  const old = root.querySelectorAll("mark.vocab-hl");
  if (old.length) {
    old.forEach((m) => m.replaceWith(...Array.from(m.childNodes)));
    root.normalize();
  }
  if (lexicon.size === 0) return;

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) nodes.push(n as Text);

  for (const node of nodes) {
    const text = node.data;
    const tokens = tokenize(text);
    if (tokens.length === 0) continue;
    let frag: DocumentFragment | null = null;
    let last = 0;
    for (const t of tokens) {
      const hit = findInLexicon(t.text, lexicon);
      if (!hit) continue;
      const alpha = highlightAlpha(hit.value);
      if (alpha <= 0) continue;
      frag ??= document.createDocumentFragment();
      if (t.start > last) frag.append(text.slice(last, t.start));
      const mark = document.createElement("mark");
      mark.className = "vocab-hl";
      mark.style.setProperty("--hl", String(alpha));
      mark.dataset.word = hit.key;
      mark.textContent = text.slice(t.start, t.end);
      frag.append(mark);
      last = t.end;
    }
    if (!frag) continue;
    if (last < text.length) frag.append(text.slice(last));
    node.replaceWith(frag);
  }
}

/** Sayfa metnindeki sözlük kelimelerini sayar (taban biçime göre). */
export function countLexiconWords(text: string, lexicon: ReadonlyMap<string, number>): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const t of tokenize(text)) {
    const hit = findInLexicon(t.text, lexicon);
    if (hit) counts[hit.key] = (counts[hit.key] ?? 0) + 1;
  }
  return counts;
}
