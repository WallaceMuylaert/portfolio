// Botão "Apoiar": abre um Payment Link do Stripe em que a pessoa escolhe o valor.
// O link fica em APOIO (src/dados.ts) e VITE_APOIO_URL no build troca ele. É público de propósito
// (qualquer visitante vê), então pode ir para dentro do site. Sem link válido o botão some.

// client_reference_id aceita letras, números, - e _, até 200 caracteres (regra do Stripe).
const REFERENCIA = /^[\w-]{1,200}$/;
// Só leva para o Stripe (buy. e donate.stripe.com) ou para um domínio próprio do Stripe em wbarbosa.dev.br (ex.: pagar.wbarbosa.dev.br).
// Um erro de digitação na variável tira o botão do ar, em vez de mandar o visitante para outro site.
const STRIPE = new Set(['buy.stripe.com', 'donate.stripe.com']);
const confiavel = (host: string) => STRIPE.has(host) || host.endsWith('.wbarbosa.dev.br');

// Monta o endereço final com a origem do clique (portfolio-pt, porco...). O Stripe guarda essa origem
// no pagamento e manda no webhook checkout.session.completed, então dá para saber de onde veio cada apoio.
export function linkDeApoio(base: string | undefined, origem: string): string | null {
  if (!base?.trim()) return null;
  let url: URL;
  try {
    url = new URL(base.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || !confiavel(url.hostname)) return null;
  if (REFERENCIA.test(origem)) url.searchParams.set('client_reference_id', origem);
  return url.toString();
}
