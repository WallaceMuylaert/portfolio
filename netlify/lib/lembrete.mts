// Lembrete de estudo da Trilha, no estilo do Duolingo: Web Push padrão (Service Worker + Push API + chaves VAPID).
// Cada aparelho guarda uma inscrição. Uma função agendada (netlify/functions/trilha-lembretes.mts) roda a cada 15 minutos
// e manda o aviso para quem marcou aquele horário, no fuso do próprio aparelho.
//
// Como fica guardado no Netlify Blobs (mesma gaveta da Trilha):
//   aviso/<fuso>/<HH>/<id>   o lembrete em si, separado por fuso e hora, para a função ler só o que vence agora
//   insc/<id>                aponta para a chave acima, para trocar a hora sem deixar lembrete velho para trás
// O id é um resumo (SHA-256) do endereço da inscrição: o endereço em si não vira nome de arquivo.
import type { getStore } from "@netlify/blobs";
import webpush from "web-push";

type Gaveta = ReturnType<typeof getStore>;
export interface Inscricao { endpoint: string; keys: { p256dh: string; auth: string } }
export interface Aviso {
  sub: Inscricao;
  min: number; // minutos depois da meia-noite, no fuso do aparelho
  dias: number[]; // 0 = domingo
  fuso: string;
  so: boolean; // só avisa se a pessoa ainda não estudou no dia
  uid?: string; // quem entrou na conta: o servidor lê o progresso de lá
  ult?: string; // último dia estudado, enviado pelo aparelho (visitante)
  seq?: number; // dias seguidos, enviado pelo aparelho
  enviado?: string; // dia (no fuso) do último aviso, para não repetir
}

// Só serviços de push conhecidos: o servidor nunca manda pedidos para um endereço qualquer.
const SERVICOS = [/^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)notify\.windows\.com$/, /(^|\.)push\.apple\.com$/];
const B64 = /^[A-Za-z0-9_-]{16,200}={0,2}$/;
export function inscricaoValida(s: unknown): s is Inscricao {
  const x = s as Inscricao;
  if (!x || typeof x.endpoint !== "string" || x.endpoint.length > 1000 || !x.keys || !B64.test(x.keys.p256dh ?? "") || !B64.test(x.keys.auth ?? "")) return false;
  try {
    const u = new URL(x.endpoint);
    return u.protocol === "https:" && !u.port && SERVICOS.some((r) => r.test(u.hostname));
  } catch { return false; }
}

export const fusoValido = (f: unknown): f is string => {
  if (typeof f !== "string" || f.length > 64) return false;
  try { new Intl.DateTimeFormat("en", { timeZone: f }); return true; } catch { return false; }
};
export const HORA = /^([01]\d|2[0-3]):([0-5]\d)$/;
export const DIA = /^\d{4}-\d{2}-\d{2}$/;

export async function idDe(endpoint: string) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(endpoint));
  return [...new Uint8Array(h)].slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("");
}
// "/" separa pastas no Blobs; o fuso America/Sao_Paulo vira America~Sao_Paulo
const pasta = (fuso: string) => fuso.replaceAll("/", "~");
export const chaveDo = (a: Pick<Aviso, "fuso" | "min">, id: string) => `aviso/${pasta(a.fuso)}/${String(Math.floor(a.min / 60)).padStart(2, "0")}/${id}`;

// Dia, minutos e dia da semana de agora no fuso da pessoa.
export function agoraEm(fuso: string, quando = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: fuso, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23" }).formatToParts(quando).map((x) => [x.type, x.value]));
  return { dia: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute), sem: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday) };
}

const soma = (dia: string, n: number) => { const [y, m, d] = dia.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
// A mesma conta de dias seguidos do app (trilha/app/app.js, ofensiva): a cada 7 dias seguidos ganha um protetor (até 2), que salva um dia perdido.
export function ofensiva(dias: Record<string, number> | undefined, hoje: string) {
  const k = Object.keys(dias ?? {}).filter((d) => DIA.test(d) && dias![d]).sort();
  let n = 0, sh = 0;
  if (k.length) for (let d = k[0]; d <= hoje; d = soma(d, 1)) {
    if (dias![d]) { n++; if (n % 7 === 0) sh = Math.min(2, sh + 1); }
    else if (d < hoje) { if (sh && n) sh--; else { n = 0; sh = 0; } }
  }
  return { n, ult: k.at(-1) ?? "" };
}

// Manda quando passou da hora marcada (até 1 hora depois, caso uma rodada falhe), no dia escolhido e uma vez por dia.
export function vence(a: Aviso, agora: ReturnType<typeof agoraEm>, ult = a.ult ?? "") {
  if (!a.dias.includes(agora.sem) || a.enviado === agora.dia) return false;
  if (agora.min < a.min || agora.min - a.min >= 60) return false;
  return !(a.so && ult === agora.dia);
}

// Texto do aviso. Varia com o dia, para não virar ruído.
export function mensagem(seq: number, estudouHoje: boolean, dia: string) {
  const v = Number(dia.slice(-2)) % 3;
  if (estudouHoje) return { titulo: "Mais uma volta de bonde?", texto: "Você já estudou hoje. Se sobrar tempo, as questões da revisão estão esperando.", url: "/trilha/#revisao" };
  if (seq > 0) return {
    titulo: seq === 1 ? "Seu primeiro dia seguido está esperando" : `Sua sequência de ${seq} dias está esperando`,
    texto: ["Um capítulo de 5 minutos já mantém a chama acesa.", "Responda uma questão hoje e a sequência continua.", "O bondinho espera você. Bastam 5 minutos."][v],
    url: "/trilha/#hoje",
  };
  return {
    titulo: ["Hora do bonde", "Bora estudar um pouquinho?", "Seu capítulo do dia está pronto"][v],
    texto: ["5 minutos de Trilha hoje e você começa uma sequência nova.", "Um capítulo curto, um chefão e pronto: o dia já conta.", "Pouco por dia leva longe. Comece pelo capítulo de hoje."][v],
    url: "/trilha/#hoje",
  };
}

export const vapid = () => {
  const pub = process.env.VAPID_PUBLIC_KEY, priv = process.env.VAPID_PRIVATE_KEY;
  return pub && priv ? { pub, priv, assunto: process.env.VAPID_SUBJECT || "https://wbarbosa.dev.br" } : null;
};

// Envia um aviso. Devolve "sumiu" quando o serviço diz que a inscrição não existe mais.
// "opcoes" deixa outro uso (a vez no Pig Head) pedir um aviso urgente e curto; a Trilha segue com o padrão.
export async function enviar(sub: Inscricao, corpo: { titulo: string; texto: string; url: string }, opcoes: { TTL?: number; urgency?: "normal" | "high"; topic?: string } = {}) {
  const v = vapid();
  if (!v) throw new Error("Faltam as chaves VAPID no Netlify.");
  try {
    await webpush.sendNotification(sub, JSON.stringify(corpo), { vapidDetails: { subject: v.assunto, publicKey: v.pub, privateKey: v.priv }, TTL: 3 * 3600, urgency: "normal", topic: "lembrete", ...opcoes });
    return "ok" as const;
  } catch (e) {
    const s = (e as { statusCode?: number }).statusCode;
    if (s === 404 || s === 410) return "sumiu" as const;
    throw e;
  }
}

export async function apagar(st: Gaveta, id: string) {
  const p = (await st.get("insc/" + id, { type: "json" })) as { k?: string } | null;
  await Promise.all([p?.k && st.delete(p.k), st.delete("insc/" + id)]);
}

export async function guardar(st: Gaveta, id: string, a: Aviso) {
  const k = chaveDo(a, id);
  const p = (await st.get("insc/" + id, { type: "json" })) as { k?: string } | null;
  const antigo = p?.k ? ((await st.get(p.k, { type: "json" })) as Aviso | null) : null;
  if (antigo?.enviado) a.enviado ??= antigo.enviado; // trocar o horário no mesmo dia não manda dois avisos
  await st.setJSON(k, a);
  if (p?.k && p.k !== k) await st.delete(p.k);
  await st.setJSON("insc/" + id, { k });
}

// Dias seguidos e último dia estudado: da conta, quando a pessoa entrou; senão, o que o aparelho mandou.
export async function situacao(st: Gaveta, a: Aviso, hoje: string) {
  if (a.uid) {
    const e = (await st.get("estado/" + a.uid, { type: "json" }).catch(() => null)) as { days?: Record<string, number> } | null;
    if (e?.days) return ofensiva(e.days, hoje);
  }
  const ult = a.ult ?? "";
  // o número do aparelho vale enquanto a sequência não quebrou (estudou hoje ou ontem)
  return { n: ult === hoje || ult === soma(hoje, -1) ? a.seq ?? 0 : 0, ult };
}

// Uma rodada da função agendada. Lê só as pastas de hora que podem vencer agora, em cada fuso.
export async function rodada(st: Gaveta, quando = new Date()) {
  const fusos = (await st.list({ prefix: "aviso/", directories: true })).directories;
  let enviados = 0, removidos = 0;
  for (const dir of fusos) {
    const nome = dir.replace(/^aviso\//, "").replace(/\/$/, ""), fuso = nome.replaceAll("~", "/");
    if (!fusoValido(fuso)) continue;
    const agora = agoraEm(fuso, quando), h = Math.floor(agora.min / 60);
    const horas = [h, h - 1].filter((x) => x >= 0).map((x) => `aviso/${nome}/${String(x).padStart(2, "0")}/`);
    const chaves = (await Promise.all(horas.map((prefix) => st.list({ prefix })))).flatMap((r) => r.blobs.map((b) => b.key));
    await Promise.all(chaves.map(async (k) => {
      const a = (await st.get(k, { type: "json" })) as Aviso | null;
      if (!a || a.min > agora.min || agora.min - a.min >= 60 || a.enviado === agora.dia || !a.dias.includes(agora.sem)) return;
      const s = await situacao(st, a, agora.dia);
      if (!vence(a, agora, s.ult)) return;
      try {
        const r = await enviar(a.sub, mensagem(s.n, s.ult === agora.dia, agora.dia));
        if (r === "sumiu") { await apagar(st, k.split("/").pop()!); removidos++; return; }
        await st.setJSON(k, { ...a, enviado: agora.dia });
        enviados++;
      } catch (e) { console.error("Lembrete não enviado:", (e as Error).message); }
    }));
  }
  return { enviados, removidos };
}
