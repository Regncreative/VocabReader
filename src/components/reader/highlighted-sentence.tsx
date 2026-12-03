/** Cümle içinde seçilen kelimeyi fosforlu kalem gibi vurgular (büyük/küçük harf duyarsız, ilk geçiş). */
export function HighlightedSentence({ sentence, word }: { sentence: string; word: string }) {
  const idx = sentence.toLowerCase().indexOf(word.toLowerCase());
  if (idx < 0) return <>{sentence}</>;
  return (
    <>
      {sentence.slice(0, idx)}
      <mark className="-mx-px rounded-[3px] bg-highlight px-px font-medium text-fg [box-decoration-break:clone]">
        {sentence.slice(idx, idx + word.length)}
      </mark>
      {sentence.slice(idx + word.length)}
    </>
  );
}
