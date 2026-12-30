"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";

type Props = { method: string; url: string; children: React.ReactNode; label?: string; confirm?: string; className?: string; onDone?: () => void };

export function ActionButton({ method, url, children, label, confirm, className = "btn", onDone }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run() {
    if (confirm && !window.confirm(confirm)) return;
    setBusy(true);
    setError("");
    const r = await api(method, url);
    setBusy(false);
    if (!r.ok) return setError(r.issues[0]?.message ?? r.error);
    onDone?.();
    router.refresh();
  }
  return (
    <>
      <button type="button" className={className} onClick={run} disabled={busy} aria-label={label} title={label}>{children}</button>
      {error && <span role="alert" className="bad small">{error}</span>}
    </>
  );
}
