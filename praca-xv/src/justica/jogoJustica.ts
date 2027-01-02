// A justiça dentro do jogo: liga a ficha, a polícia e o processo às telas e ao mundo.
// O que é regra (o que é crime, o que pesa, quem cobra) está em justica.ts e é testado lá;
// aqui fica o que aparece na tela e o que muda no mundo (guardas, lixo para recolher).
import { Mesh, MeshStandardMaterial, BoxGeometry, type Object3D } from 'three';
import type { Populacao } from '../npc/populacao.ts';
import type { Grade } from '../mundo/grade.ts';
import type { Interacoes } from '../motor/interacoes.ts';
import type { Lugar } from '../mundo/tipos.ts';
import { Ficha, Processo, INFRACOES, COBRA, type Dono, type TipoInfracao } from './justica.ts';
import { Policia } from './policia.ts';

export interface PortaJustica {
  populacao: Populacao;
  grade: Grade;
  interacoes: Interacoes;
  cena: Object3D;
  jogador(): { x: number; z: number; noCarro: boolean; velocidade: number };
  /** de onde saem os guardas (a viatura, se houver) */
  baseDaPolicia(): { x: number; z: number };
  /** centro da praça (onde fica o lixo do serviço à comunidade) */
  praca: { x: number; z: number };
  aviso(texto: string, segundos: number): void;
  cartao(titulo: string, texto: string, rodape: string): void;
  /** o tempo passa (prisão): avança dias e põe o jogador no começo */
  cumprirPrisao(dias: number): void;
  /** o bolso do jogador: paga parcelas e dívidas (sem ele, a parcela sai de graça como antes) */
  carteira?: { readonly saldo: number; pagar(valor: number, motivo: string): boolean };
}

const CHAVE = 'pracaViva.ficha';
const $ = (id: string) => document.getElementById(id)!;
const reais = (v: number) => `R$ ${Math.round(v).toLocaleString('pt-BR')}`;

export class JogoJustica {
  readonly ficha: Ficha;
  readonly policia: Policia;
  private porta: PortaJustica;
  private processo: Processo | null = null;
  private socorro: { x: number; z: number; t: number; perto: number } | null = null;
  private lixos: { lugar: Lugar; malha: Mesh }[] = [];
  private recolhidos = 0;
  private relogioHud = 0;

  constructor(porta: PortaJustica) {
    this.porta = porta;
    let salvo = null;
    try { salvo = JSON.parse(localStorage.getItem(CHAVE) ?? 'null'); } catch { /* sem armazenamento */ }
    this.ficha = Ficha.carregar(salvo);
    this.policia = new Policia(porta.populacao, porta.grade);
    $('entregar').onclick = () => this.abrirProcesso(false);
    $('dividas').onclick = () => this.verDividas();
    this.atualizarHud();
  }

  /** a tela do processo está aberta: o mundo espera */
  get pausado() { return this.processo !== null || $('processo').style.display === 'grid'; }

  private salvar() { try { localStorage.setItem(CHAVE, JSON.stringify(this.ficha.salvar())); } catch { /* sem armazenamento */ } }

  /** registra um crime: avisa o que é, conta as testemunhas e chama a polícia */
  crime(tipo: TipoInfracao, x: number, z: number, vitima = -1) {
    const testemunhas = this.porta.populacao.testemunhas(x, z, 25, vitima);
    const nivel = this.ficha.registrar({ tipo, quando: Date.now(), x, z, testemunhas });
    const i = INFRACOES[tipo];
    this.porta.aviso(`${i.contravencao ? 'Isso é contravenção penal' : 'Isso é crime'}: ${i.nome} (${i.lei})${testemunhas ? `. ${testemunhas} pessoa${testemunhas > 1 ? 's' : ''} viu` : ''}`, 4);
    const base = this.porta.baseDaPolicia();
    this.policia.comecar(nivel >= 3 ? 3 : nivel >= 2 ? 2 : 1, base.x, base.z);
    this.salvar();
    this.atualizarHud();
  }

  /** derrubou alguém com o carro: é lesão no trânsito; quem para e ajuda não comete a fuga */
  atropelou(eid: number, x: number, z: number) {
    if (this.socorro && Math.hypot(this.socorro.x - x, this.socorro.z - z) < 10) return;
    this.crime('lesao_transito', x, z, eid);
    this.socorro = { x, z, t: 0, perto: 0 };
  }

  /** bateu em algo: prejuízo para o dono (sem querer não é crime, mas tem que pagar) */
  dano(dono: Dono, oque: string, valor: number) {
    const d = this.ficha.danificar(dono, oque, valor);
    if (!d) return;
    this.porta.aviso(`Prejuízo no ${oque}: ${reais(d.valor)}, cobrado por ${COBRA[dono].quem.split(',')[0]}`, 3.5);
    this.salvar();
    this.atualizarHud();
  }

  passo(dt: number) {
    const j = this.porta.jogador();
    const r = this.policia.passo(dt, j);
    if (r === 'preso') this.abrirProcesso(true);
    else if (r === 'fugiu') this.porta.aviso('A polícia perdeu você de vista, mas o caso continua aberto', 4);
    // socorro: ficar por perto e parado ajuda; sumir dali é fuga do local
    if (this.socorro) {
      const s = this.socorro, d = Math.hypot(j.x - s.x, j.z - s.z);
      s.t += dt;
      if (d < 15 && j.velocidade < 1) s.perto += dt;
      if (s.perto > 6) { this.porta.aviso('Você parou para ajudar: não é fuga do local', 3); this.socorro = null; }
      else if (d > 80 && s.t < 90) { this.socorro = null; this.crime('fuga_local', s.x, s.z); }
      else if (s.t >= 90) this.socorro = null;
    }
    this.relogioHud -= dt;
    if (this.relogioHud <= 0) { this.relogioHud = 0.5; this.atualizarHud(); }
  }

  virarDia() {
    const c = this.porta.carteira;
    let atrasou = false;
    this.ficha.virarDia(c ? (v, oque) => { const ok = c.pagar(v, oque); if (!ok) atrasou = true; return ok; } : undefined);
    if (atrasou) this.porta.aviso('Parcela do acordo atrasada: sem dinheiro no bolso, a dívida cresceu', 4);
    this.salvar(); this.atualizarHud();
  }

  private atualizarHud() {
    const n = this.ficha.nivel();
    $('justica').style.display = n ? 'flex' : 'none';
    $('estrelas').textContent = `Procurado ${'★'.repeat(n)}${'☆'.repeat(3 - n)}`;
    const total = this.ficha.total();
    $('dividas').style.display = total > 0 ? 'block' : 'none';
    $('dividas').textContent = `Deve ${reais(total)}`;
    $('servico').style.display = this.lixos.length ? 'block' : 'none';
    $('servico').textContent = `Serviço à comunidade: ${this.recolhidos}/${this.recolhidos + this.lixos.length} lixos`;
  }

  // ---------- tela do processo ----------
  abrirProcesso(flagrante: boolean) {
    if (this.processo || !this.ficha.infracoes.length) return;
    this.policia.parar();
    this.socorro = null;
    this.processo = new Processo(this.ficha, flagrante);
    this.mostrarEtapa(this.processo.etapa());
  }

  private mostrarEtapa(e: ReturnType<Processo['etapa']>) {
    const tela = $('processo');
    if (!e) { tela.style.display = 'none'; this.terminarProcesso(); return; }
    tela.style.display = 'grid';
    tela.querySelector('h2')!.textContent = e.titulo;
    tela.querySelector('p')!.textContent = e.texto;
    const opcoes = tela.querySelector('.opcoes')!;
    opcoes.innerHTML = '';
    for (const o of e.opcoes) {
      const b = document.createElement('button');
      b.className = 'principal'; b.textContent = o.rotulo;
      b.onclick = () => this.mostrarEtapa(this.processo!.escolher(o.id));
      opcoes.appendChild(b);
    }
  }

  private terminarProcesso() {
    const r = this.processo?.resultado;
    this.processo = null;
    this.salvar();
    if (r === 'prisao') {
      this.porta.cumprirPrisao(2);
      this.porta.cartao('O tempo passou', 'Você cumpriu parte da pena e saiu. A condenação fica nos seus antecedentes, e um novo crime pesa mais.', 'O crime não compensa: você não ganhou nada com ele.');
    } else if (r === 'pena_alternativa') {
      this.comecarServico();
      this.porta.cartao('Serviço à comunidade', 'Recolha o lixo espalhado pela praça. Quando terminar, a pena está cumprida.', 'Prestação de serviço à comunidade: Código Penal, art. 46.');
    } else if (r === 'absolvicao') this.porta.cartao('Absolvido', 'Sem provas suficientes, você foi absolvido. Na dúvida, a Justiça decide a favor do acusado.', '');
    this.atualizarHud();
  }

  private verDividas() {
    const tela = $('processo');
    const donos = (['estado', 'municipio', 'particular'] as Dono[]).filter((d) => this.ficha.total(d) > 0);
    if (!donos.length) return;
    tela.style.display = 'grid';
    tela.querySelector('h2')!.textContent = 'O que você deve';
    tela.querySelector('p')!.textContent = donos.map((d) => `${reais(this.ficha.total(d))} para ${COBRA[d].quem}. ${COBRA[d].como}`).join(' ') +
      (this.ficha.dividas.some((d) => !d.parcelas) ? ' Sem acordo, a dívida cresce todo dia com juros e multa.' : ' Com o acordo, uma parcela é paga por dia.');
    const opcoes = tela.querySelector('.opcoes')!;
    opcoes.innerHTML = '';
    const botao = (rotulo: string, f: () => void) => { const b = document.createElement('button'); b.className = 'principal'; b.textContent = rotulo; b.onclick = f; opcoes.appendChild(b); };
    const c = this.porta.carteira;
    if (c && c.saldo > 0) botao(`Pagar com a carteira (${reais(Math.min(c.saldo, this.ficha.total()))})`, () => {
      const pago = this.ficha.pagar(Math.min(c.saldo, this.ficha.total() + 1));
      if (pago) c.pagar(pago, 'pagamento de dívida');
      this.porta.aviso(this.ficha.total() > 0 ? `Pagou ${reais(pago)}. Ainda deve ${reais(this.ficha.total())}` : `Pagou ${reais(pago)}. Dívida quitada!`, 4);
      this.salvar(); tela.style.display = 'none'; this.atualizarHud();
    });
    if (this.ficha.dividas.some((d) => !d.parcelas)) botao('Fazer acordo e parcelar', () => { for (const d of donos) this.ficha.parcelar(d); this.salvar(); tela.style.display = 'none'; this.atualizarHud(); });
    botao('Fechar', () => { tela.style.display = 'none'; });
  }

  // ---------- serviço à comunidade: recolher o lixo da praça ----------
  private comecarServico() {
    const mat = new MeshStandardMaterial({ color: '#d8d2c4', roughness: 0.9 });
    const { x: cx, z: cz } = this.porta.praca;
    let tentativas = 0;
    while (this.lixos.length < 6 && tentativas++ < 200) {
      const a = tentativas * 2.39996, d = 6 + (tentativas % 7) * 5;
      const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      if (!this.porta.grade.andavel(x, z)) continue;
      const lugar: Lugar = { id: `lixo:${this.lixos.length}:${Date.now()}`, tipo: 'lixo', x, z, meio: [0.2, 0.2] };
      const malha = new Mesh(new BoxGeometry(0.35, 0.18, 0.28), mat);
      malha.position.set(x, 0.12, z); malha.rotation.y = a;
      this.porta.cena.add(malha);
      this.lixos.push({ lugar, malha });
    }
    this.recolhidos = 0;
    this.porta.interacoes.adicionar(this.lixos.map((l) => l.lugar));
  }

  /** o jogador terminou de usar algo: se era lixo do serviço, conta */
  usou(id: string) {
    const i = this.lixos.findIndex((l) => l.lugar.id === id);
    if (i < 0) return;
    const [l] = this.lixos.splice(i, 1);
    this.porta.cena.remove(l.malha);
    this.porta.interacoes.removerPrefixo(id);
    this.recolhidos++;
    if (!this.lixos.length) this.porta.cartao('Pena cumprida', 'Você terminou o serviço à comunidade. A praça agradece.', '');
    this.atualizarHud();
  }
}
