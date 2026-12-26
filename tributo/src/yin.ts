// YIN (de Cheveigné & Kawahara, 2002) com SIMD: 4 amostras por instrução.
let buf: StaticArray<f32> = new StaticArray<f32>(0);
let diff: StaticArray<f32> = new StaticArray<f32>(0);
let half: i32 = 0;
let minTau: i32 = 0;
let maxTau: i32 = 0;
let rate: f32 = 48000;
let lastClarity: f32 = 0;

export function init(sampleRate: f32, size: i32): usize {
  rate = sampleRate;
  half = size >> 1;
  buf = new StaticArray<f32>(size + 8);
  diff = new StaticArray<f32>(half);
  minTau = <i32>Mathf.floor(sampleRate / 1100.0);
  maxTau = min(half - 1, <i32>Mathf.ceil(sampleRate / 65.0));
  return changetype<usize>(buf);
}

export function clarity(): f32 { return lastClarity; }

export function detect(threshold: f32): f32 {
  const b = changetype<usize>(buf);
  const d = changetype<usize>(diff);
  const n4 = half & ~3;
  // função diferença: soma de (x[i] - x[i+tau])^2
  for (let tau = 1; tau <= maxTau; tau++) {
    let acc = f32x4.splat(0);
    const off = <usize>tau << 2;
    for (let i = 0; i < n4; i += 4) {
      const p = b + (<usize>i << 2);
      const x = v128.load(p);
      const y = v128.load(p + off);
      const e = f32x4.sub(x, y);
      acc = f32x4.add(acc, f32x4.mul(e, e));
    }
    let sum = f32x4.extract_lane(acc, 0) + f32x4.extract_lane(acc, 1) + f32x4.extract_lane(acc, 2) + f32x4.extract_lane(acc, 3);
    for (let i = n4; i < half; i++) {
      const e = load<f32>(b + (<usize>i << 2)) - load<f32>(b + (<usize>(i + tau) << 2));
      sum += e * e;
    }
    store<f32>(d + (<usize>tau << 2), sum);
  }
  // diferença normalizada cumulativa
  store<f32>(d, 1);
  let running: f32 = 0;
  for (let tau = 1; tau <= maxTau; tau++) {
    const v = load<f32>(d + (<usize>tau << 2));
    running += v;
    store<f32>(d + (<usize>tau << 2), running != 0 ? v * <f32>tau / running : 1);
  }
  // primeiro mínimo abaixo do limiar
  let tau = -1;
  for (let t = minTau; t <= maxTau; t++) {
    if (load<f32>(d + (<usize>t << 2)) < threshold) {
      while (t + 1 <= maxTau && load<f32>(d + (<usize>(t + 1) << 2)) < load<f32>(d + (<usize>t << 2))) t++;
      tau = t;
      break;
    }
  }
  if (tau < 0) { lastClarity = 0; return 0; }
  let better: f32 = <f32>tau;
  if (tau > 1 && tau < maxTau) {
    const a = load<f32>(d + (<usize>(tau - 1) << 2));
    const c0 = load<f32>(d + (<usize>tau << 2));
    const c = load<f32>(d + (<usize>(tau + 1) << 2));
    const den = a + c - 2 * c0;
    if (den != 0) better = <f32>tau + (a - c) / (2 * den);
  }
  lastClarity = 1 - load<f32>(d + (<usize>tau << 2));
  return rate / better;
}
