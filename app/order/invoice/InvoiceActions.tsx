"use client";

import { Check, Copy, Printer } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

export function InvoiceActions({ copyText }: { copyText: string }) {
  const [copied, setCopied] = useState(false);

  async function onCopy() {
    try {
      await navigator.clipboard.writeText(copyText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // ignore
    }
  }

  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-tarp p-4 text-paper print:hidden">
      <div className="flex flex-wrap gap-2.5">
        <button type="button" onClick={() => window.print()} className="btn btn-strap min-h-11 px-5 text-sm">
          <Printer className="size-4" aria-hidden />
          Распечатать / Сохранить PDF
        </button>
        <button
          type="button"
          onClick={onCopy}
          className="btn min-h-11 border-[1.5px] border-paper/35 px-4 text-sm text-paper hover:bg-paper/10"
        >
          {copied ? <Check className="size-4 text-strap" aria-hidden /> : <Copy className="size-4" aria-hidden />}
          {copied ? "Реквизиты скопированы" : "Копировать реквизиты"}
        </button>
      </div>
      <Link href="/catalog" className="text-sm text-paper/80 underline underline-offset-2 hover:text-paper">
        Вернуться в каталог
      </Link>
    </div>
  );
}
