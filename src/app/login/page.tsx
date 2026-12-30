"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";

export default function Login() {
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await api("POST", "/api/login", { pin });
    if (r.ok) return router.replace("/");
    setError(r.error);
    setPin("");
    setBusy(false);
  }
  return (
    <main className="shell narrow">
      <h1>Painel DelukhaTCG</h1>
      <form className="panel stack" onSubmit={submit}>
        <div>
          <label htmlFor="pin">PIN</label>
          <input id="pin" type="password" inputMode="numeric" autoComplete="current-password" autoFocus required value={pin}
            onChange={(e) => setPin(e.target.value)} aria-invalid={!!error} aria-describedby="pin-erro" />
          <p id="pin-erro" role="alert" className="error small">{error}</p>
        </div>
        <button className="btn primary" disabled={busy}>Entrar</button>
      </form>
    </main>
  );
}
