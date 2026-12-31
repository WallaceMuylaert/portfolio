# Gente da Praça Viva

Arquivos prontos para o jogo, gerados por `scripts/importar-humanos.mjs` a partir das versões
gratuitas (Standard) de três pacotes da **Quaternius** (https://quaternius.com), todos sob
**CC0 1.0** (domínio público):

- *Universal Base Characters*: `homem.glb`, `mulher.glb` (corpo, rosto, olhos, sobrancelhas) e os
  cabelos `Hair_*.glb` (inclui a barba). Texturas reduzidas para 1024 px em WebP; mapas de relevo
  e de aspereza retirados.
- *Universal Animation Library* e *Universal Animation Library 2*: `UAL1_animacoes.glb` e
  `UAL2_animacoes.glb`, só o esqueleto e as animações usadas pelo jogo, sem os dedos.

A roupa, o tom de pele e a cor do cabelo de cada pessoa são pintados pelo jogo (`src/humanos/modelo.ts`).
