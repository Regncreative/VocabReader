"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useState, useTransition } from "react";
import { deleteVocabularyAction, updateVocabularyAction } from "@/app/vocabulary/actions";
import { Button, Kbd } from "@/components/ui/button";
import { TrashIcon } from "@/components/ui/icons";
import { Segmented, SegmentedButton } from "@/components/ui/segmented";
import { cn } from "@/lib/cn";
import { STATUS_LABELS } from "@/lib/format";
import {
  FIELD_LIMITS,
  PART_OF_SPEECH_LABELS,
  PARTS_OF_SPEECH,
  VOCABULARY_STATUSES,
  type VocabularyStatusValue,
} from "@/lib/vocabulary";

type Editable = {
  id: string;
  word: string;
  meaning: string | null;
  definition: string | null;
  partOfSpeech: string | null;
  exampleSentence: string | null;
  status: VocabularyStatusValue;
};

/** Metin gibi görünen, üzerine gelince/odaklanınca düzenlenebilir hâle gelen alanlar. */
const fieldClass =
  "w-full rounded-xl bg-transparent px-2.5 py-2 text-[13px] text-fg outline-none ring-1 ring-transparent ring-inset " +
  "transition-[background-color,box-shadow] placeholder:text-faint hover:bg-subtle focus:bg-canvas focus:ring-line-strong";

/**
 * Kelimenin elle düzenlenen alanları. Değişiklik olduğunda alt kısımda kaydet çubuğu belirir
 * (Ctrl/⌘ + S ile de kaydedilir). Form yalnızca başka bir kelimeye geçince (key) sıfırlanır.
 * `children` (karşılaşmalar) form alanları ile silme bölümü arasında gösterilir.
 */
export function WordDetailForm({
  vocabulary,
  afterDeleteHref,
  children,
}: {
  vocabulary: Editable;
  afterDeleteHref: string;
  children?: React.ReactNode;
}) {
  const router = useRouter();
  const ids = useId();
  const initial = {
    meaning: vocabulary.meaning ?? "",
    definition: vocabulary.definition ?? "",
    partOfSpeech: vocabulary.partOfSpeech ?? "",
    exampleSentence: vocabulary.exampleSentence ?? "",
    status: vocabulary.status,
  };
  const [values, setValues] = useState(initial);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const [confirmDelete, setConfirmDelete] = useState(false);

  const dirty = (Object.keys(initial) as (keyof typeof initial)[]).some((k) => values[k] !== initial[k]);
  const set = <K extends keyof typeof values>(k: K, v: (typeof values)[K]) => {
    setValues((prev) => ({ ...prev, [k]: v }));
    setMessage(null);
  };

  const submit = useCallback(
    () =>
      startTransition(async () => {
        const res = await updateVocabularyAction(vocabulary.id, values);
        if (res.ok) {
          // Sunucu metinleri kırpar; form da aynı hâle gelsin ki "değişiklik var" görünmesin
          setValues((v) => ({
            ...v,
            meaning: v.meaning.trim(),
            definition: v.definition.trim(),
            exampleSentence: v.exampleSentence.trim(),
          }));
          setMessage({ kind: "ok", text: "Değişiklikler kaydedildi" });
        } else {
          setMessage({ kind: "error", text: res.error });
        }
      }),
    [vocabulary.id, values],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s" && dirty && !pending) {
        e.preventDefault();
        submit();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dirty, pending, submit]);

  // Başarı mesajı kısa süre sonra kendiliğinden kaybolur
  useEffect(() => {
    if (message?.kind !== "ok") return;
    const t = setTimeout(() => setMessage(null), 2200);
    return () => clearTimeout(t);
  }, [message]);

  const remove = () =>
    startTransition(async () => {
      const res = await deleteVocabularyAction(vocabulary.id);
      if (res.ok) router.replace(afterDeleteHref);
      else {
        setConfirmDelete(false);
        setMessage({ kind: "error", text: res.error });
      }
    });

  return (
    <form
      className="mt-6"
      onSubmit={(e) => {
        e.preventDefault();
        if (dirty) submit();
      }}
    >
      <fieldset>
        <legend className="mb-2 text-xs font-medium text-muted">Öğrenme durumu</legend>
        <Segmented label="Öğrenme durumu" className="flex w-full [&>*]:flex-1 [&>*]:justify-center">
          {VOCABULARY_STATUSES.map((s) => (
            <SegmentedButton key={s} active={values.status === s} onClick={() => set("status", s)}>
              <span className="flex-1">{STATUS_LABELS[s]}</span>
            </SegmentedButton>
          ))}
        </Segmented>
      </fieldset>

      <div className="mt-5 -mx-2 space-y-2">
        <Field label="Türkçe karşılığı" htmlFor={`${ids}-meaning`}>
          <input
            id={`${ids}-meaning`}
            value={values.meaning}
            maxLength={FIELD_LIMITS.meaning}
            onChange={(e) => set("meaning", e.target.value)}
            placeholder="Ekle…"
            className={cn(fieldClass, "text-[15px] font-medium")}
          />
        </Field>

        <Field label="Kelime türü" htmlFor={`${ids}-pos`}>
          <select
            id={`${ids}-pos`}
            value={values.partOfSpeech}
            onChange={(e) => set("partOfSpeech", e.target.value)}
            className={cn(fieldClass, "h-8 py-0", !values.partOfSpeech && "text-faint")}
          >
            <option value="">Belirtilmedi</option>
            {PARTS_OF_SPEECH.map((p) => (
              <option key={p} value={p}>
                {PART_OF_SPEECH_LABELS[p]}
              </option>
            ))}
          </select>
        </Field>

        <Field label="İngilizce açıklama" htmlFor={`${ids}-def`}>
          <textarea
            id={`${ids}-def`}
            value={values.definition}
            maxLength={FIELD_LIMITS.definition}
            onChange={(e) => set("definition", e.target.value)}
            rows={2}
            placeholder="Ekle…"
            className={cn(fieldClass, "min-h-9 resize-none [field-sizing:content]")}
          />
        </Field>

        <Field label="Örnek cümle" htmlFor={`${ids}-ex`}>
          <textarea
            id={`${ids}-ex`}
            value={values.exampleSentence}
            maxLength={FIELD_LIMITS.exampleSentence}
            onChange={(e) => set("exampleSentence", e.target.value)}
            rows={2}
            placeholder="Ekle…"
            className={cn(fieldClass, "min-h-9 resize-none font-serif text-[15px] leading-snug [field-sizing:content]")}
          />
        </Field>
      </div>

      {children}

      {/* Kaydet çubuğu: yalnızca değişiklik varken ya da sonuç mesajı gösterilirken */}
      {dirty || message ? (
        <div className="sticky bottom-0 z-10 -mx-5 mt-6 flex min-h-12 items-center justify-between gap-2 border-t border-line bg-canvas/95 px-5 py-2.5 backdrop-blur animate-fade-in">
          {message && !dirty ? (
            <span
              role={message.kind === "error" ? "alert" : "status"}
              className={cn("text-xs font-medium", message.kind === "error" ? "text-danger" : "text-status-learned")}
            >
              {message.text}
            </span>
          ) : (
            <span className="text-xs text-muted">Kaydedilmemiş değişiklikler</span>
          )}
          {dirty ? (
            <div className="flex items-center gap-1.5">
              <Button type="button" variant="ghost" size="sm" onClick={() => setValues(initial)} disabled={pending}>
                Vazgeç
              </Button>
              <Button type="submit" variant="primary" size="sm" disabled={pending}>
                {pending && !confirmDelete ? "Kaydediliyor…" : "Kaydet"}
                <Kbd className="bg-white/20 dark:bg-black/15">Ctrl S</Kbd>
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="mt-8 border-t border-line pt-4">
        {confirmDelete ? (
          <div className="space-y-2.5 animate-fade-in" role="group" aria-label="Silmeyi onayla">
            <p className="text-xs text-muted">
              “{vocabulary.word}”, tüm karşılaşmaları ve öğrenme geçmişi kalıcı olarak silinecek. Bu işlem geri alınamaz.
            </p>
            <div className="flex gap-1.5">
              <Button type="button" size="sm" variant="ghost" onClick={() => setConfirmDelete(false)} disabled={pending}>
                Vazgeç
              </Button>
              <Button type="button" size="sm" variant="danger" onClick={remove} disabled={pending}>
                {pending ? "Siliniyor…" : "Kalıcı olarak sil"}
              </Button>
            </div>
          </div>
        ) : (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="-ml-2.5 hover:text-danger"
            onClick={() => setConfirmDelete(true)}
          >
            <TrashIcon size={14} />
            Kelimeyi sil
          </Button>
        )}
      </div>
    </form>
  );
}

function Field({ label, htmlFor, children }: { label: string; htmlFor: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="block px-2 text-xs font-medium text-faint">
        {label}
      </label>
      <div className="mt-0.5">{children}</div>
    </div>
  );
}
