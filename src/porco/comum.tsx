// Peças usadas pela página de quem marca e pela de quem assiste.
import { useEffect, useRef, type ReactNode } from 'react';

export const ler = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
export const gravar = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* navegação privada: vale só nesta visita */ } };
export const vibra = (ms: number | number[]) => navigator.vibrate?.(ms);

// Tela acesa durante a partida: o celular fica na mesa e não apaga no meio da rodada.
export function useTelaAcesa(ligada: boolean) {
  useEffect(() => {
    if (!ligada || !('wakeLock' in navigator)) return undefined;
    let trava: WakeLockSentinel | null = null;
    let vivo = true;
    const pede = () => {
      if (document.visibilityState !== 'visible') return;
      navigator.wakeLock.request('screen').then((t) => { if (vivo) trava = t; else t.release(); }).catch(() => {});
    };
    pede();
    document.addEventListener('visibilitychange', pede);
    return () => { vivo = false; document.removeEventListener('visibilitychange', pede); trava?.release().catch(() => {}); };
  }, [ligada]);
}

// Janela nativa (<dialog>): prende o foco, fecha no Esc e no voltar do Android, sem biblioteca.
export function Janela({ aberta, aoFechar, titulo, children, className = '' }: { aberta: boolean; aoFechar: () => void; titulo: string; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  // Quando quem fecha é o próprio estado (aberta virou false), o "close" do <dialog> chega depois,
  // sozinho: ele não pode ser tratado como se a pessoa tivesse fechado.
  const peloEstado = useRef(false);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (aberta && !d.open) d.showModal();
    if (!aberta && d.open) { peloEstado.current = true; d.close(); }
  }, [aberta]);
  return (
    <dialog ref={ref} className={`porco-janela ${className}`} aria-label={titulo} onClose={() => { if (peloEstado.current) peloEstado.current = false; else aoFechar(); }} onClick={(e) => e.target === ref.current && aoFechar()}>
      <div className="porco-janela-corpo">{children}</div>
    </dialog>
  );
}


// Aviso sonoro curto (dois toques), para quando o celular não vibra, como no iPhone.
// O navegador só libera som depois de um toque da pessoa: destravaSom() vai no botão de entrar.
let audio: AudioContext | null = null;
export const somLigado = () => audio?.state === 'running';
export function destravaSom() {
  try { audio ??= new AudioContext(); audio.resume().catch(() => {}); } catch { /* sem áudio */ }
}
export function tocaAviso() {
  if (!audio || audio.state !== 'running') return;
  const t = audio.currentTime;
  [660, 880].forEach((freq, i) => {
    const o = audio!.createOscillator();
    const g = audio!.createGain();
    const ini = t + i * 0.17;
    o.type = 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, ini);
    g.gain.exponentialRampToValueAtTime(0.3, ini + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ini + 0.16);
    o.connect(g).connect(audio!.destination);
    o.start(ini);
    o.stop(ini + 0.17);
  });
}
