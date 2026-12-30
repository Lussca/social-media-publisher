"use client";
import { useRef, useState } from "react";

export function CopyField({ label, value }: { label: string; value: string }) {
  const [state, setState] = useState("");
  const pre = useRef<HTMLPreElement>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setState("Copiado");
      setTimeout(() => setState(""), 2000);
    } catch {
      window.getSelection()?.selectAllChildren(pre.current!);
      setState("Selecionado: copie pelo teclado");
    }
  }
  return (
    <section className="copy">
      <header>
        <h2>{label}</h2>
        <span className="row">
          <span role="status" className="small muted">{state}</span>
          <button type="button" className="btn" onClick={copy} disabled={!value} aria-label={`Copiar ${label.toLowerCase()}`}>Copiar</button>
        </span>
      </header>
      <pre ref={pre}>{value || <span className="muted">Vazio</span>}</pre>
    </section>
  );
}
