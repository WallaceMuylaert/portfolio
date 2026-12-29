import { getStore } from "@netlify/blobs";
import type { Config } from "@netlify/functions";
import { logado } from "../lib/sessao.mts";
import type { Feedback, Metricas, Secao, Visita } from "../../src/tipos.ts";

// O que chega do navegador não é conferido na gravação: qualquer campo pode faltar.
type Salvo<T> = Partial<T> & { serverTimestamp?: string };
type Contagem = Record<string, number>;

/**
 * Busca todos os itens de um store do Netlify Blobs
 */
async function getAllItems<T>(storeName: string): Promise<Salvo<T>[]> {
  try {
    const store = getStore(storeName);
    const { blobs } = await store.list();

    if (!blobs || blobs.length === 0) return [];

    const items = await Promise.all(
      blobs.map(async (blob) => {
        try {
          return (await store.get(blob.key, { type: "json" })) as Salvo<T> | null;
        } catch {
          return null;
        }
      })
    );

    return items.filter((i) => i !== null);
  } catch (error) {
    console.error(`Erro ao buscar ${storeName}:`, error);
    return [];
  }
}

/**
 * Agrega as métricas para o dashboard
 */
function aggregateMetrics(visits: Salvo<Visita>[], feedbacks: Salvo<Feedback>[], pageViews: Salvo<Secao>[]): Metricas<Salvo<Visita>, Salvo<Feedback>> {
  const now = new Date();

  // Visitas por dia (últimos 7 dias)
  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(now);
    date.setDate(date.getDate() - i);
    return date.toISOString().split("T")[0];
  }).reverse();

  const visitsByDay = last7Days.map((day) => ({
    date: day,
    count: visits.filter((v) => {
      const ts = v.serverTimestamp || v.timestamp;
      return ts && ts.startsWith(day);
    }).length,
  }));

  // Dispositivos
  const deviceStats = visits.reduce<Contagem>((acc, v) => {
    if (v.device) acc[v.device] = (acc[v.device] || 0) + 1;
    return acc;
  }, {});

  // Browsers
  const browserStats = visits.reduce<Contagem>((acc, v) => {
    if (v.browser) acc[v.browser] = (acc[v.browser] || 0) + 1;
    return acc;
  }, {});

  // Seções mais visitadas
  const sectionStats = pageViews.reduce<Contagem>((acc, v) => {
    if (v.section) acc[v.section] = (acc[v.section] || 0) + 1;
    return acc;
  }, {});

  // Média de rating
  const avgRating = feedbacks.length
    ? (
        feedbacks.reduce((sum, f) => sum + (f.rating || 0), 0) /
        feedbacks.length
      ).toFixed(1)
    : 0;

  // % que encontrou o que precisava
  const foundPercent = feedbacks.length
    ? Math.round(
        (feedbacks.filter((f) => f.foundWhatNeeded).length /
          feedbacks.length) *
          100
      )
    : 0;

  // Visitas hoje
  const today = now.toISOString().split("T")[0];
  const visitsToday = visits.filter((v) => {
    const ts = v.serverTimestamp || v.timestamp;
    return ts && ts.startsWith(today);
  }).length;

  // Visitantes únicos
  const uniqueVisitors = new Set(
    visits.map((v) => v.visitorId).filter(Boolean)
  ).size;

  // Visitantes recorrentes
  const returningVisitors = visits.filter((v) => v.isReturning).length;

  // OS stats
  const osStats = visits.reduce<Contagem>((acc, v) => {
    if (v.os) acc[v.os] = (acc[v.os] || 0) + 1;
    return acc;
  }, {});

  // Ordena visitas e feedbacks por timestamp (mais recentes primeiro)
  const sortByTime = (a: Salvo<Visita | Feedback>, b: Salvo<Visita | Feedback>) => {
    const tsA = a.serverTimestamp || a.timestamp || "";
    const tsB = b.serverTimestamp || b.timestamp || "";
    return tsB.localeCompare(tsA);
  };

  return {
    totalVisits: visits.length,
    visitsToday,
    uniqueVisitors,
    returningVisitors,
    totalFeedbacks: feedbacks.length,
    avgRating: Number(avgRating),
    foundPercent,
    visitsByDay,
    deviceStats,
    browserStats,
    osStats,
    sectionStats,
    recentVisits: [...visits].sort(sortByTime).slice(0, 100),
    recentFeedbacks: [...feedbacks].sort(sortByTime).slice(0, 100),
  };
}

export default async (req: Request) => {
  const headers = {
    "Content-Type": "application/json",
    "Cache-Control": "private, no-store",
  };

  if (req.method !== "GET") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers,
    });
  }

  // Aqui há contatos de quem deixou feedback: só para quem entrou no painel.
  if (!logado(req)) {
    return new Response(JSON.stringify({ error: "Entre no painel para continuar." }), {
      status: 401,
      headers,
    });
  }

  try {
    // Busca todos os dados dos 3 stores em paralelo
    const [visits, feedbacks, pageViews] = await Promise.all([
      getAllItems<Visita>("portfolio-visits"),
      getAllItems<Feedback>("portfolio-feedbacks"),
      getAllItems<Secao>("portfolio-pageviews"),
    ]);

    const metrics = aggregateMetrics(visits, feedbacks, pageViews);

    return new Response(JSON.stringify(metrics), {
      status: 200,
      headers,
    });
  } catch (error) {
    console.error("Erro ao gerar métricas:", error);
    return new Response(
      JSON.stringify({ error: (error as Error).message }),
      { status: 500, headers }
    );
  }
};

export const config: Config = {
  path: "/api/metrics",
};
