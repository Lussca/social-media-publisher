"use client";
import { upload } from "@vercel/blob/client";
import { ArrowLeft, Check, Film, Upload } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { formatDay, localToUtc, utcToLocal } from "@/lib/posts/time";
import { LIMITS, NETWORK_NAMES, NETWORKS, VIDEO_MAX_BYTES, VIDEO_TYPES, type Issue, type Network, type Post, type PostInput } from "@/lib/posts/types";
import { NetworkIcon } from "./NetworkIcon";
import { Tabs } from "./Tabs";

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

export function PostForm({ post, day = "" }: { post?: Post; day?: string }) {
  const router = useRouter();
  const start = initial(post);
  const when = post ? utcToLocal(post.scheduledAt) : { date: day, time: "18:00" };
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
  // O id nasce aqui: se a resposta se perder, salvar de novo não cria outra postagem.
  const [id] = useState(() => post?.id ?? crypto.randomUUID());
  const [version, setVersion] = useState(post?.version);
  const [tab, setTab] = useState<Network>(NETWORKS.find((n) => start.on[n]) ?? "instagram");
  const [over, setOver] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const active = NETWORKS.filter((n) => on[n]);
  const shown = active.includes(tab) ? tab : active[0];

  useEffect(() => { if (saved) dialog.current?.showModal(); }, [saved]);
  useEffect(() => { if (issues.length) document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(); }, [issues]);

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
    const r = await api<{ post: Post }>(version ? "PUT" : "POST", version ? `/api/posts/${id}` : "/api/posts", { ...input, id, version });
    setBusy(false);
    setIssues(r.ok ? [] : r.issues);
    if (!r.ok) {
      const first = NETWORKS.find((n) => r.issues.some((i) => i.field.startsWith(`${n}.`)));
      if (first && !r.issues.some((i) => i.field.startsWith(`${shown}.`))) setTab(first);
      return setError(r.error);
    }
    setVersion(r.data.post.version);
    if (asDraft || !r.data.post.targets.some((x) => x.status === "draft")) return leave(r.data.post);
    setSaved(r.data.post);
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

  const area = (k: keyof Texts, label: string, max: number, field: string, multiline = true) => (
    <Field key={k} id={k} label={label} value={t(k)} onChange={edit(k)} max={max} error={issue(field)} multiline={multiline} grow={multiline} />
  );
  return (
    <form className="compose" onSubmit={save} noValidate>
      <div className="bar">
        <Link className="btn icon" href="/" aria-label="Voltar ao calendário"><ArrowLeft aria-hidden /></Link>
        <h1>{post ? "Editar postagem" : "Nova postagem"}</h1>
      </div>

      <main className="cols">
        <div className="left">
          <Field id="title" label="Nome da postagem" value={title} onChange={setTitle} max={LIMITS.postTitle} error={issue("title")} />
          <div className="two">
            <Field id="date" label="Data" type="date" value={date} onChange={setDate} error={issue("scheduledAt")} />
            <Field id="time" label="Hora (Brasília)" type="time" value={time} onChange={setTime} />
          </div>
          <fieldset className="pick">
            <legend>Redes</legend>
            <div>
              {NETWORKS.map((n) => (
                <label key={n}>
                  <input className="sr" type="checkbox" checked={on[n]} disabled={published(n)} onChange={(e) => { setOn({ ...on, [n]: e.target.checked }); if (e.target.checked) setTab(n); }} />
                  {on[n] ? <Check size={18} strokeWidth={3} aria-hidden /> : <NetworkIcon network={n} />}{NETWORK_NAMES[n]}
                </label>
              ))}
            </div>
            {issue("targets") && <p className="bad small" role="alert">{issue("targets")}</p>}
          </fieldset>
          <Field id="base" label="Legenda base" value={base} onChange={setBase} multiline hint="Vai para todas as redes. O que você mudar em uma delas fica só nela." />
          <div className={`drop ${over ? "over" : ""} ${issue("videoUrl") ? "wrong" : ""}`}
            onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); if (!video && progress === null) pickVideo(e.dataTransfer.files[0]); }}>
            {video ? (
              <div className="row"><Film size={20} aria-hidden /><strong>Vídeo enviado</strong><button type="button" className="btn" onClick={() => setVideo(null)}>Remover</button></div>
            ) : progress !== null ? (
              <><strong>Enviando vídeo: {Math.round(progress)}%</strong><div className="meter" role="progressbar" aria-label="Envio do vídeo" aria-valuenow={Math.round(progress)} aria-valuemin={0} aria-valuemax={100}><div style={{ width: `${progress}%` }} /></div></>
            ) : (
              <div className="row">
                <label className="btn" style={{ margin: 0 }}><Upload size={18} aria-hidden />Escolher vídeo
                  <input className="sr" id="video" type="file" accept="video/mp4,video/quicktime" onChange={(e) => pickVideo(e.target.files?.[0])} aria-describedby="video-info" />
                </label>
                <span className="dim">ou arraste para cá{on.instagram ? "" : " (opcional)"}</span>
              </div>
            )}
            <p id="video-info" className="small dim">MP4 ou MOV, até 200 MB. Só o Instagram exige o vídeo aqui.</p>
            {issue("videoUrl") && <p className="bad small" role="alert">{issue("videoUrl")}</p>}
          </div>
        </div>

        <section className="card sheet" aria-label="Texto de cada rede">
          {shown ? (
            <>
              <Tabs networks={active} value={shown} onChange={setTab} panelId="textos"
                flag={(n) => issues.some((i) => i.field.startsWith(`${n}.`)) && <span className="flag">corrigir</span>} />
              <div id="textos" role="tabpanel" aria-labelledby={`textos-${shown}`} className="body">
                {shown === "youtube" ? (
                  <>
                    {area("ytTitle", "Título", LIMITS.ytTitle, "youtube.title", false)}
                    {area("ytDescription", "Descrição", LIMITS.ytDescription, "youtube.description")}
                    <Field id="ytTags" label="Tags, separadas por vírgula" value={t("ytTags")} onChange={edit("ytTags")} max={LIMITS.ytTags} error={issue("youtube.tags")} />
                  </>
                ) : area(shown, "Legenda", LIMITS.caption, `${shown}.caption`)}
              </div>
            </>
          ) : <div className="body"><p className="dim">Marque ao menos uma rede para escrever os textos.</p></div>}
        </section>
      </main>

      <div className="actions">
        {error && !saved && <p role="alert" className="bad">{error}</p>}
        <button className="btn" value="draft" disabled={busy || progress !== null}>Salvar rascunho</button>
        <button className="btn go" value="continue" disabled={busy || progress !== null}>Continuar</button>
      </div>

      {saved && (
        <dialog ref={dialog} className="card" aria-labelledby="confere" onClose={() => { setSaved(null); setError(""); }}>
          <h2 id="confere">Confira antes de agendar</h2>
          <dl>
            <div><dt>Postagem</dt><dd>{saved.title}</dd></div>
            <div><dt>Quando</dt><dd>{formatDay(saved.scheduledAt)} às {utcToLocal(saved.scheduledAt).time}</dd></div>
            {saved.targets.map((x) => (
              <div key={x.id}>
                <dt>{NETWORK_NAMES[x.network]}, {x.network === "instagram" ? "publica sozinho" : "você publica com a ajuda do painel"}</dt>
                <dd>{x.fields.title ?? (x.fields.caption || "Sem legenda")}</dd>
              </div>
            ))}
          </dl>
          {error && <p role="alert" className="bad">{error}</p>}
          <div className="row">
            <button type="button" className="btn go" onClick={confirm} disabled={busy}>Confirmar agendamento</button>
            <button type="button" className="btn" onClick={() => dialog.current?.close()}>Voltar e editar</button>
          </div>
        </dialog>
      )}
    </form>
  );
}

type FieldProps = {
  id: string; label: string; value: string; onChange: (v: string) => void;
  max?: number; error?: string; hint?: string; multiline?: boolean; type?: string; grow?: boolean;
};
function Field({ id, label, value, onChange, max, error, hint, multiline, grow, type = "text" }: FieldProps) {
  const props = {
    id, value, "aria-invalid": !!error, "aria-describedby": `${id}-info`,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(e.target.value),
  };
  return (
    <div className={grow ? "grow" : undefined}>
      <label htmlFor={id}>{label}</label>
      {multiline ? <textarea {...props} /> : <input type={type} {...props} />}
      <div id={`${id}-info`} className="hint">
        <span className={error ? "bad" : undefined} role={error ? "alert" : undefined}>{error ?? hint}</span>
        {max && value.length > max * 0.8 && <span className={value.length > max ? "bad" : undefined}>{value.length}/{max}</span>}
      </div>
    </div>
  );
}
