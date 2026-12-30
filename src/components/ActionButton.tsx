"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";

type Props = { method: string; url: string; label: string; confirm?: string; className?: string; goTo?: string };

export function ActionButton({ method, url, label, confirm, className = "btn", goTo }: Props) {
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
    if (goTo) router.push(goTo);
    router.refresh();
  }
  return (
    <span>
      <button type="button" className={className} onClick={run} disabled={busy}>{label}</button>
      {error && <span role="alert" className="error small"> {error}</span>}
    </span>
  );
}
