"use client";
import { upload } from "@vercel/blob/client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";
import { formatDay, localToUtc, utcToLocal } from "@/lib/posts/time";
import { LIMITS, NETWORK_NAMES, NETWORKS, VIDEO_MAX_BYTES, VIDEO_TYPES, type Issue, type Network, type Post, type PostInput } from "@/lib/posts/types";

type Texts = { instagram: string; tiktok: string; ytTitle: string; ytDescription: string; ytTags: string };

function initial(post?: Post) {
  const f = (n: Network) => post?.targets.find((t) => t.network === n)?.fields;
  const texts: Texts = {
    instagram: f("instagram")?.caption ?? "", tiktok: f("tiktok")?.caption ?? "",
    ytTitle: f("youtube")?.title ?? "", ytDescription: f("youtube")?.description ?? "", ytTags: (f("youtube")?.tags ?? []).join(", "),
  };
  const has = (n: Network) => (post ? post.targets.some((t) => t.network === n) : true);
  return { texts, on: { instagram: has("instagram"), youtube: has("youtube"), tiktok: has("tiktok") } };
}

export function PostForm({ post }: { post?: Post }) {
  const router = useRouter();
  const start = initial(post);
  const when = post ? utcToLocal(post.scheduledAt) : { date: "", time: "18:00" };
  const [title, setTitle] = useState(post?.title ?? "");
  const [date, setDate] = useState(when.date);
  const [time, setTime] = useState(when.time);
  const [on, setOn] = useState(start.on);
  const [base, setBase] = useState("");
  const [texts, setTexts] = useState(start.texts);
  // Campos já escritos à mão deixam de seguir a legenda base.
  const [own, setOwn] = useState<Partial<Record<keyof Texts, boolean>>>(
    post ? { instagram: on.instagram, tiktok: on.tiktok, ytDescription: on.youtube, ytTitle: on.youtube } : {},
  );
  const [video, setVideo] = useState<{ url: string; type: string } | null>(post?.videoUrl ? { url: post.videoUrl, type: post.videoType ?? "video/mp4" } : null);
  const [progress, setProgress] = useState<number | null>(null);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<Post | null>(null);
  const [id, setId] = useState(post?.id);

  const t = (k: keyof Texts) => (own[k] ? texts[k] : k === "ytTitle" ? title : k === "ytTags" ? texts.ytTags : base);
  const edit = (k: keyof Texts) => (v: string) => { setTexts({ ...texts, [k]: v }); setOwn({ ...own, [k]: true }); };
  const issue = (f: string) => issues.find((i) => i.field === f)?.message;
  const published = (n: Network) => post?.targets.some((x) => x.network === n && x.status === "published");

  async function pickVideo(file: File | undefined) {
    if (!file) return;
    setIssues(issues.filter((i) => i.field !== "videoUrl"));
    const fail = (message: string) => setIssues((x) => [...x.filter((i) => i.field !== "videoUrl"), { field: "videoUrl", message }]);
    if (!VIDEO_TYPES.includes(file.type)) return fail("Use um vídeo MP4 ou MOV.");
    if (file.size > VIDEO_MAX_BYTES) return fail("O vídeo passa de 200 MB.");
    setProgress(0);
    try {
      const name = `videos/${file.name.replace(/[^\w.-]+/g, "-")}`;
      const r = await upload(name, file, {
        access: "public", handleUploadUrl: "/api/upload", contentType: file.type, multipart: true,
        onUploadProgress: (p) => setProgress(p.percentage),
      });
      setVideo({ url: r.url, type: file.type });
    } catch {
      fail("O vídeo não foi enviado. O armazenamento pode não estar configurado ou a conexão caiu.");
    }
    setProgress(null);
  }

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const asDraft = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "draft";
    let scheduledAt = "";
    try { scheduledAt = localToUtc(date, time); } catch { /* o servidor devolve o aviso de data */ }
    const input: PostInput = { title, scheduledAt, videoUrl: video?.url, videoType: video?.type, targets: {} };
    if (on.instagram) input.targets.instagram = { caption: t("instagram") };
    if (on.tiktok) input.targets.tiktok = { caption: t("tiktok") };
    if (on.youtube) input.targets.youtube = {
      title: t("ytTitle"), description: t("ytDescription"), tags: t("ytTags").split(",").map((x) => x.trim()).filter(Boolean),
    };
    setBusy(true);
    setError("");
    const r = await api<{ post: Post }>(id ? "PUT" : "POST", id ? `/api/posts/${id}` : "/api/posts", input);
    setBusy(false);
    setIssues(r.ok ? [] : r.issues);
    if (!r.ok) return setError(r.error);
    setId(r.data.post.id);
    if (asDraft || !r.data.post.targets.some((x) => x.status === "draft")) return leave(r.data.post);
    setSaved(r.data.post);
    window.scrollTo(0, 0);
  }

  function leave(p: Post) {
    router.push(`/?m=${utcToLocal(p.scheduledAt).date.slice(0, 7)}`);
    router.refresh();
  }

  async function confirm() {
    setBusy(true);
    const r = await api<{ post: Post }>("POST", `/api/posts/${saved!.id}/confirm`);
    setBusy(false);
    if (r.ok) return leave(r.data.post);
    setError(r.issues[0]?.message ?? r.error);
  }

  if (saved) {
    return (
      <main className="shell narrow">
        <h1>Confira antes de agendar</h1>
        <dl className="panel">
          <div><dt>Postagem</dt><dd>{saved.title}</dd></div>
          <div><dt>Quando</dt><dd>{formatDay(saved.scheduledAt)} às {utcToLocal(saved.scheduledAt).time}</dd></div>
          {saved.targets.map((x) => (
            <div key={x.id}>
              <dt>{NETWORK_NAMES[x.network]} · {x.network === "instagram" ? "publica sozinho" : "você publica com a ajuda do painel"}</dt>
              <dd>{x.fields.title ?? (x.fields.caption || "Sem legenda")}</dd>
            </div>
          ))}
        </dl>
        {error && <p role="alert" className="error">{error}</p>}
        <div className="row">
          <button type="button" className="btn primary" onClick={confirm} disabled={busy}>Confirmar agendamento</button>
          <button type="button" className="btn" onClick={() => { setSaved(null); setError(""); }}>Voltar e editar</button>
        </div>
      </main>
    );
  }

  const area = (k: keyof Texts, label: string, max: number, field: string) => (
    <Field id={k} label={label} value={t(k)} onChange={edit(k)} max={max} error={issue(field)} multiline={k !== "ytTitle"} />
  );
  return (
    <main className="shell narrow">
      <Link href="/">Voltar ao calendário</Link>
      <h1>{post ? "Editar postagem" : "Nova postagem"}</h1>
      <form className="stack" onSubmit={save} noValidate>
        <div className="panel stack">
          <Field id="title" label="Nome da postagem" value={title} onChange={setTitle} max={LIMITS.postTitle} error={issue("title")} />
          <div className="two">
            <Field id="date" label="Data" type="date" value={date} onChange={setDate} error={issue("scheduledAt")} />
            <Field id="time" label="Hora (Brasília)" type="time" value={time} onChange={setTime} />
          </div>
          <fieldset className="pick">
            <legend>Redes</legend>
            {NETWORKS.map((n) => (
              <label key={n}>
                <input type="checkbox" checked={on[n]} disabled={published(n)} onChange={(e) => setOn({ ...on, [n]: e.target.checked })} />
                {NETWORK_NAMES[n]}
              </label>
            ))}
          </fieldset>
          {issue("targets") && <p className="error small" role="alert">{issue("targets")}</p>}
        </div>
        <div className="panel">
          <label htmlFor="video">Vídeo {on.instagram ? "" : "(opcional)"}</label>
          {video && <p className="row"><span className="st-published">Vídeo enviado</span><button type="button" className="btn" onClick={() => setVideo(null)}>Remover</button></p>}
          {!video && progress === null && <input id="video" type="file" accept="video/mp4,video/quicktime" onChange={(e) => pickVideo(e.target.files?.[0])} aria-invalid={!!issue("videoUrl")} />}
          {progress !== null && <><progress max={100} value={progress} aria-label="Envio do vídeo" /><p className="small muted">Enviando: {Math.round(progress)}%</p></>}
          <p className="hint">MP4 ou MOV, até 200 MB. Só o Instagram exige o vídeo aqui; nas outras redes você envia direto do seu aparelho.</p>
          {issue("videoUrl") && <p className="error small" role="alert">{issue("videoUrl")}</p>}
        </div>
        <div className="panel">
          <Field id="base" label="Legenda base" value={base} onChange={setBase} multiline
            hint="Preenche as redes abaixo. O que você editar em uma rede fica só nela." />
        </div>
        {on.instagram && <section className="panel stack"><h2>Instagram</h2>{area("instagram", "Legenda", LIMITS.caption, "instagram.caption")}</section>}
        {on.youtube && (
          <section className="panel stack">
            <h2>YouTube</h2>
            {area("ytTitle", "Título", LIMITS.ytTitle, "youtube.title")}
            {area("ytDescription", "Descrição", LIMITS.ytDescription, "youtube.description")}
            <Field id="ytTags" label="Tags, separadas por vírgula" value={t("ytTags")} onChange={edit("ytTags")} max={LIMITS.ytTags} error={issue("youtube.tags")} />
          </section>
        )}
        {on.tiktok && <section className="panel stack"><h2>TikTok</h2>{area("tiktok", "Legenda", LIMITS.caption, "tiktok.caption")}</section>}
        {error && <p role="alert" className="error">{error}</p>}
        <div className="row">
          <button className="btn primary" value="continue" disabled={busy || progress !== null}>Continuar</button>
          <button className="btn" value="draft" disabled={busy || progress !== null}>Salvar rascunho</button>
        </div>
      </form>
    </main>
  );
}

type FieldProps = {
  id: string; label: string; value: string; onChange: (v: string) => void;
  max?: number; error?: string; hint?: string; multiline?: boolean; type?: string;
};
function Field({ id, label, value, onChange, max, error, hint, multiline, type = "text" }: FieldProps) {
  const props = {
    id, value, "aria-invalid": !!error, "aria-describedby": `${id}-info`,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(e.target.value),
  };
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      {multiline ? <textarea {...props} /> : <input type={type} {...props} />}
      <div id={`${id}-info`} className="hint">
        <span className={error ? "error" : undefined} role={error ? "alert" : undefined}>{error ?? hint}</span>
        {max && value.length > max * 0.8 && <span className={value.length > max ? "error" : undefined}>{value.length}/{max}</span>}
      </div>
    </div>
  );
}
