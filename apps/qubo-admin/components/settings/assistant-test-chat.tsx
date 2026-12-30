"use client";

import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { HandoverReason } from "@qubo/ai";
import { RotateCcw, Send } from "lucide-react";
import { cn } from "@qubo/shared/utils";
import { testAssistantAction } from "@/app/assistant-actions";
import { Select, TextInput } from "@/components/settings/controls";
import { Surface } from "@/components/settings/settings-group";
import { Button } from "@/components/ui/button";
import { formatters } from "@/lib/format";

type Line = { from: "customer" | "ai"; body: string; handover?: HandoverReason | null; used?: string[] };

/** Asks the assistant with the saved settings; nothing here reaches the inbox. */
export function AssistantTestChat({ site, locales, greeting }: { site: string; locales: string[]; greeting: string | null }) {
  const t = useTranslations("settings.assistant");
  const tReasons = useTranslations("inbox.assistant.reasons");
  const { localeName } = formatters(useLocale());
  const [lines, setLines] = useState<Line[]>([]);
  const [text, setText] = useState("");
  const [locale, setLocale] = useState(locales[0] ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const send = () => {
    const body = text.trim();
    if (!body || pending) return;
    const asked: Line[] = [...lines, { from: "customer", body }];
    setLines(asked);
    setText("");
    setError(null);
    start(async () => {
      const r = await testAssistantAction(site, asked.filter((l) => l.body).slice(-20).map(({ from, body }) => ({ from, body })), locale || null);
      if (r.ok) setLines([...asked, { from: "ai", body: r.text, handover: r.handover, used: r.used }]);
      else {
        // The question goes back into the field, so it can be sent again.
        setLines(lines);
        setText(body);
        setError(r.error);
      }
    });
  };

  return (
    <Surface flush>
      <div className="max-h-96 min-h-32 space-y-2.5 overflow-y-auto p-4 sm:p-5" aria-live="polite">
        {greeting && <Bubble from="ai">{greeting}</Bubble>}
        {!lines.length && !greeting && <p className="text-sm text-muted-foreground">{t("testEmpty")}</p>}
        {lines.map((l, i) => (
          <div key={i} className="space-y-1">
            {l.body && <Bubble from={l.from}>{l.body}</Bubble>}
            {l.handover && <p className="text-xs text-amber-800 dark:text-amber-300">{t("testHandover", { reason: tReasons(l.handover) })}</p>}
            {l.used && l.used.length > 0 && (
              <details className="text-xs text-muted-foreground">
                <summary className="cursor-pointer">{t("testUsed", { count: l.used.length })}</summary>
                <ul className="mt-1 list-disc pl-4">
                  {l.used.map((u, n) => (
                    <li key={n}>{u}</li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        ))}
        {pending && <p className="text-xs text-muted-foreground">{t("testThinking")}</p>}
      </div>
      {error && (
        <p role="alert" className="px-4 pb-3 text-sm text-destructive sm:px-5">
          {error}
        </p>
      )}
      <form
        className="flex flex-wrap items-center gap-2 border-t p-3 sm:px-5"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <TextInput value={text} onChange={(e) => setText(e.target.value)} maxLength={4000} placeholder={t("testPlaceholder")} aria-label={t("testPlaceholder")} className="min-w-40 flex-1" autoComplete="off" />
        {locales.length > 1 && (
          <Select value={locale} onChange={(e) => setLocale(e.target.value)} aria-label={t("testLocale")} className="w-auto">
            {locales.map((l) => (
              <option key={l} value={l}>
                {localeName(l)}
              </option>
            ))}
          </Select>
        )}
        <Button type="submit" size="sm" disabled={pending || !text.trim()}>
          <Send /> {t("testSend")}
        </Button>
        {lines.length > 0 && (
          <Button type="button" variant="ghost" size="icon-sm" onClick={() => (setLines([]), setError(null))} aria-label={t("testReset")} title={t("testReset")}>
            <RotateCcw />
          </Button>
        )}
      </form>
    </Surface>
  );
}

function Bubble({ from, children }: { from: Line["from"]; children: React.ReactNode }) {
  return <p className={cn("w-fit max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-sm", from === "customer" ? "ml-auto rounded-br-md bg-foreground/85 text-background" : "rounded-bl-md border")}>{children}</p>;
}
