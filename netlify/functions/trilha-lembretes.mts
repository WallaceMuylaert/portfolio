// Trilha · envia os lembretes de estudo. Roda sozinha a cada 15 minutos (só no site publicado, não nas prévias).
// O trabalho todo está em netlify/lib/lembrete.mts.
import { getStore } from "@netlify/blobs";
import type { Config } from "@netlify/functions";
import { rodada, vapid } from "../lib/lembrete.mts";

export default async () => {
  if (!vapid()) return;
  const r = await rodada(getStore({ name: "trilha", consistency: "strong" }));
  if (r.enviados || r.removidos) console.log(`Lembretes: ${r.enviados} enviados, ${r.removidos} inscrições vencidas removidas`);
};

export const config: Config = { schedule: "*/15 * * * *" };
