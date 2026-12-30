import { LogIn } from "lucide-react";

const ERRORS: Record<string, string> = {
  conta: "Esta conta do GitHub não tem acesso ao painel.",
  falha: "O login não foi concluído. Tente de novo.",
  config: "O login ainda não foi configurado neste endereço.",
};

export default async function Login({ searchParams }: { searchParams: Promise<{ erro?: string | string[] }> }) {
  const { erro } = await searchParams;
  const message = typeof erro === "string" && Object.hasOwn(ERRORS, erro) ? ERRORS[erro] : null;
  return (
    <main className="login">
      <div className="card">
        <h1>Painel DelukhaTCG</h1>
        {message && <p role="alert" className="bad">{message}</p>}
        <a className="btn go" href="/api/auth/github"><LogIn size={18} aria-hidden />Entrar com GitHub</a>
      </div>
    </main>
  );
}
