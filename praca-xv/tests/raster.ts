// Prévia sem placa de vídeo: desenha malhas com pele (skinning) num buffer de pixels, com
// profundidade, textura e luz simples, e grava um PNG. Serve para conferir pose, rosto e roupa
// em testes e na máquina de quem não tem GPU.
import { Matrix4, Vector3, type Camera, type Mesh, type Object3D, type SkinnedMesh } from 'three';
import type { Pixels } from './humanos-node.ts';

export function desenhar(objetos: Object3D[], camera: Camera, L: number, A: number, texturas: Map<string, Pixels>, fundo = [200, 210, 220]) {
  const cor = new Float32Array(L * A * 3), prof = new Float32Array(L * A).fill(Infinity);
  for (let i = 0; i < L * A; i++) cor.set(fundo, i * 3);
  camera.updateMatrixWorld(true);
  const vp = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  const luz = new Vector3(0.4, 0.8, 0.6).normalize();
  const v = new Vector3();
  for (const raiz of objetos) {
    raiz.updateMatrixWorld(true);
    raiz.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh || !m.visible) return;
      let vis = true; for (let p: Object3D | null = m; p; p = p.parent) if (!p.visible) vis = false;
      if (!vis) return;
      const g = m.geometry, pos = g.getAttribute('position'), uv = g.getAttribute('uv'), vc = g.getAttribute('color'), tom = g.getAttribute('tom');
      const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as { name?: string; map?: { name?: string } | null; color?: { r: number; g: number; b: number } };
      const nomeTex = mat.map?.name || (mat.name?.startsWith('tex:') ? mat.name.slice(4) : '');
      const tex = texturas.get(nomeTex) ?? [...texturas.entries()].find(([k]) => nomeTex && k.includes(nomeTex))?.[1];
      const n = pos.count, P = new Float32Array(n * 3), S = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        v.fromBufferAttribute(pos, i);
        if ((m as SkinnedMesh).isSkinnedMesh) (m as SkinnedMesh).applyBoneTransform(i, v);
        v.applyMatrix4(m.matrixWorld);
        P.set([v.x, v.y, v.z], i * 3);
        v.applyMatrix4(vp);
        S.set([(v.x * 0.5 + 0.5) * L, (1 - (v.y * 0.5 + 0.5)) * A, v.z], i * 3);
      }
      const idx = g.getIndex();
      const tris = idx ? idx.count / 3 : n / 3;
      for (let t = 0; t < tris; t++) {
        const a = idx ? idx.getX(t * 3) : t * 3, b = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, c = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        // normal da face (luz dos dois lados, como material de dois lados)
        const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
        const wx = P[c * 3] - P[a * 3], wy = P[c * 3 + 1] - P[a * 3 + 1], wz = P[c * 3 + 2] - P[a * 3 + 2];
        let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
        const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
        const lam = 0.35 + 0.65 * Math.abs(nx * luz.x + ny * luz.y + nz * luz.z);
        const x0 = S[a * 3], y0 = S[a * 3 + 1], x1 = S[b * 3], y1 = S[b * 3 + 1], x2 = S[c * 3], y2 = S[c * 3 + 1];
        const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
        if (Math.abs(area) < 1e-9) continue;
        const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2))), maxX = Math.min(L - 1, Math.ceil(Math.max(x0, x1, x2)));
        const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2))), maxY = Math.min(A - 1, Math.ceil(Math.max(y0, y1, y2)));
        for (let py = minY; py <= maxY; py++) for (let px = minX; px <= maxX; px++) {
          const qx = px + 0.5, qy = py + 0.5;
          const w0 = ((x1 - qx) * (y2 - qy) - (x2 - qx) * (y1 - qy)) / area;
          const w1 = ((x2 - qx) * (y0 - qy) - (x0 - qx) * (y2 - qy)) / area;
          const w2 = 1 - w0 - w1;
          if (w0 < 0 || w1 < 0 || w2 < 0) continue;
          const z = w0 * S[a * 3 + 2] + w1 * S[b * 3 + 2] + w2 * S[c * 3 + 2];
          const k = py * L + px;
          if (z >= prof[k]) continue;
          let r = mat.color?.r ?? 0.8, gg = mat.color?.g ?? 0.8, bb = mat.color?.b ?? 0.8;
          if (tex && uv) {
            const u = w0 * uv.getX(a) + w1 * uv.getX(b) + w2 * uv.getX(c), vv = w0 * uv.getY(a) + w1 * uv.getY(b) + w2 * uv.getY(c);
            const tx = Math.min(tex.largura - 1, Math.max(0, Math.floor((u - Math.floor(u)) * tex.largura)));
            const ty = Math.min(tex.altura - 1, Math.max(0, Math.floor((vv - Math.floor(vv)) * tex.altura)));
            const ti = (ty * tex.largura + tx) * 4;
            if (tex.rgba[ti + 3] < 100) continue; // recorte (cabelo, cílios)
            r = (tex.rgba[ti] / 255) ** 2.2; gg = (tex.rgba[ti + 1] / 255) ** 2.2; bb = (tex.rgba[ti + 2] / 255) ** 2.2;
          }
          if (vc) {
            const cr = w0 * vc.getX(a) + w1 * vc.getX(b) + w2 * vc.getX(c), cg = w0 * vc.getY(a) + w1 * vc.getY(b) + w2 * vc.getY(c), cb = w0 * vc.getZ(a) + w1 * vc.getZ(b) + w2 * vc.getZ(c);
            const ca = vc.itemSize === 4 ? w0 * vc.getW(a) + w1 * vc.getW(b) + w2 * vc.getW(c) : 0;
            if (tom) {
              // o mesmo que o material do jogo: textura vezes tom de pele, ou a cor da roupa
              const tr = tom.getX(a), tg = tom.getY(a), tb = tom.getZ(a);
              r = r * tr * (1 - ca) + cr * ca; gg = gg * tg * (1 - ca) + cg * ca; bb = bb * tb * (1 - ca) + cb * ca;
            } else { r *= cr; gg *= cg; bb *= cb; }
          }
          prof[k] = z;
          cor[k * 3] = 255 * Math.min(1, (r * lam) ** (1 / 2.2)); cor[k * 3 + 1] = 255 * Math.min(1, (gg * lam) ** (1 / 2.2)); cor[k * 3 + 2] = 255 * Math.min(1, (bb * lam) ** (1 / 2.2));
        }
      }
    });
  }
  return Uint8Array.from(cor);
}
