"use client";
import { Check, Copy } from "lucide-react";
import { useRef, useState } from "react";

export function CopyField({ label, value }: { label: string; value: string }) {
  const [state, setState] = useState<"" | "ok" | "manual">("");
  const text = useRef<HTMLParagraphElement>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setState("ok");
      setTimeout(() => setState(""), 1800);
    } catch {
      window.getSelection()?.selectAllChildren(text.current!);
      setState("manual");
    }
  }
  return (
    <section className="copy">
      <header>
        <h3>{label}</h3>
        <button type="button" className="btn" onClick={copy} disabled={!value} aria-label={`Copiar ${label.toLowerCase()}`}>
          {state === "ok" ? <Check size={18} aria-hidden /> : <Copy size={18} aria-hidden />}{state === "ok" ? "Copiado" : "Copiar"}
        </button>
      </header>
      <p ref={text}>{value || <span className="dim">Vazio</span>}</p>
      <span role="status" className={state === "manual" ? "small dim" : "sr"}>{state === "manual" ? "Texto selecionado. Use Ctrl+C para copiar." : state === "ok" ? `${label} copiado` : ""}</span>
    </section>
  );
}
