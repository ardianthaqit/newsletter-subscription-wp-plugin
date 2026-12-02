import * as THREE from 'three';

/**
 * Time-keyed camera keyframe. All fields except `t` are optional after the first
 * key; missing values are inherited from the previous key.
 */
export interface CameraKey {
  t: number;
  pos?: THREE.Vector3Like;
  target?: THREE.Vector3Like;
  fov?: number; // vertical, degrees
  roll?: number; // radians
  focus?: number; // focus distance in scene units
  aperture?: number; // aperture radius in scene units (0 = pinhole)
}

interface ResolvedKey {
  t: number;
  v: number[];
}

/**
 * Non-uniform Catmull-Rom (cardinal) spline in *time*: tangents are computed from
 * velocities so speed stays continuous across keys with uneven spacing.
 * `ease` keys get zero tangents (clean ease-in/out, no overshoot).
 */
export class TimeSpline {
  private keys: ResolvedKey[];
  private tangents: number[][];
  constructor(keys: { t: number; v: number[]; ease?: boolean }[], tension = 0) {
    this.keys = keys.map((k) => ({ t: k.t, v: k.v.slice() }));
    const n = keys.length;
    const dim = keys[0].v.length;
    this.tangents = keys.map((k, i) => {
      const m = new Array(dim).fill(0);
      if (k.ease || n < 2) return m;
      if (i === 0 || i === n - 1) {
        const a = keys[i === 0 ? 0 : n - 2];
        const b = keys[i === 0 ? 1 : n - 1];
        for (let d = 0; d < dim; d++) m[d] = ((b.v[d] - a.v[d]) / (b.t - a.t)) * (1 - tension);
        return m;
      }
      const p = keys[i - 1];
      const q = keys[i + 1];
      for (let d = 0; d < dim; d++) {
        const v0 = (k.v[d] - p.v[d]) / (k.t - p.t);
        const v1 = (q.v[d] - k.v[d]) / (q.t - k.t);
        // weighted harmonic-ish blend keeps monotone segments from overshooting
        const w0 = (q.t - k.t) / (q.t - p.t);
        const w1 = (k.t - p.t) / (q.t - p.t);
        m[d] = (v0 * w0 + v1 * w1) * (1 - tension);
        // Fritsch-Carlson limiter: no overshoot between keys (monotone per axis)
        if (v0 * v1 <= 0) m[d] = 0;
        else {
          const lim = 3 * Math.min(Math.abs(v0), Math.abs(v1));
          if (Math.abs(m[d]) > lim) m[d] = Math.sign(m[d]) * lim;
        }
      }
      return m;
    });
  }
  sample(t: number): number[] {
    const k = this.keys;
    if (t <= k[0].t) {
      // linear extrapolation with the start tangent (keeps motion alive for pre-roll)
      const m = this.tangents[0];
      return k[0].v.map((x, d) => x + m[d] * (t - k[0].t));
    }
    if (t >= k[k.length - 1].t) {
      const last = k.length - 1;
      const m = this.tangents[last];
      return k[last].v.map((x, d) => x + m[d] * (t - k[last].t));
    }
    let i = 0;
    while (i < k.length - 2 && t > k[i + 1].t) i++;
    const a = k[i];
    const b = k[i + 1];
    const h = b.t - a.t;
    const s = (t - a.t) / h;
    const s2 = s * s;
    const s3 = s2 * s;
    const h00 = 2 * s3 - 3 * s2 + 1;
    const h10 = s3 - 2 * s2 + s;
    const h01 = -2 * s3 + 3 * s2;
    const h11 = s3 - s2;
    const ma = this.tangents[i];
    const mb = this.tangents[i + 1];
    return a.v.map((x, d) => h00 * x + h10 * h * ma[d] + h01 * b.v[d] + h11 * h * mb[d]);
  }
}

export interface CameraState {
  position: THREE.Vector3;
  target: THREE.Vector3;
  fov: number;
  roll: number;
  focus: number;
  aperture: number;
}

/** Cinematic camera controller driven by spline keyframes. */
export class CameraRig {
  private posSpline: TimeSpline;
  private tgtSpline: TimeSpline;
  private lensSpline: TimeSpline;
  constructor(keys: (CameraKey & { ease?: boolean })[]) {
    const resolved: Required<CameraKey>[] = [];
    let prev: Required<CameraKey> | null = null;
    for (const k of keys) {
      const r: Required<CameraKey> = {
        t: k.t,
        pos: k.pos ?? prev!.pos,
        target: k.target ?? prev!.target,
        fov: k.fov ?? prev?.fov ?? 45,
        roll: k.roll ?? prev?.roll ?? 0,
        focus: k.focus ?? prev?.focus ?? 10,
        aperture: k.aperture ?? prev?.aperture ?? 0,
      };
      resolved.push(r);
      prev = r;
    }
    const ease = keys.map((k) => !!k.ease);
    this.posSpline = new TimeSpline(
      resolved.map((k, i) => ({ t: k.t, v: [k.pos.x, k.pos.y, k.pos.z], ease: ease[i] })),
    );
    this.tgtSpline = new TimeSpline(
      resolved.map((k, i) => ({ t: k.t, v: [k.target.x, k.target.y, k.target.z], ease: ease[i] })),
    );
    this.lensSpline = new TimeSpline(
      resolved.map((k, i) => ({ t: k.t, v: [k.fov, k.roll, Math.log(k.focus), k.aperture], ease: ease[i] })),
    );
  }
  sample(t: number): CameraState {
    const p = this.posSpline.sample(t);
    const g = this.tgtSpline.sample(t);
    const l = this.lensSpline.sample(t);
    return {
      position: new THREE.Vector3(p[0], p[1], p[2]),
      target: new THREE.Vector3(g[0], g[1], g[2]),
      fov: l[0],
      roll: l[1],
      focus: Math.exp(l[2]),
      aperture: Math.max(0, l[3]),
    };
  }
}

/**
 * Apply a camera state to a THREE camera, including sub-frame lens sampling:
 * `jitter` is a sub-pixel offset (pixels) for anti-aliasing and `lens` a point on
 * the unit disk for physically based depth of field (thin-lens camera).
 */
export function applyCameraState(
  cam: THREE.PerspectiveCamera,
  s: CameraState,
  width: number,
  height: number,
  jitter: [number, number] = [0, 0],
  lens: [number, number] = [0, 0],
  up = new THREE.Vector3(0, 1, 0),
) {
  cam.fov = s.fov;
  cam.aspect = width / height;
  const fwd = s.target.clone().sub(s.position).normalize();
  // Build an orthonormal basis with roll.
  let right = new THREE.Vector3().crossVectors(fwd, up);
  if (right.lengthSq() < 1e-10) right.set(1, 0, 0);
  right.normalize();
  let camUp = new THREE.Vector3().crossVectors(right, fwd).normalize();
  if (s.roll) {
    const q = new THREE.Quaternion().setFromAxisAngle(fwd, s.roll);
    right.applyQuaternion(q);
    camUp.applyQuaternion(q);
  }
  // Thin lens: offset the eye on the aperture disk, keep the focus plane fixed.
  const eye = s.position.clone();
  const focusPoint = s.position.clone().addScaledVector(fwd, s.focus);
  if (s.aperture > 0 && (lens[0] !== 0 || lens[1] !== 0)) {
    eye.addScaledVector(right, lens[0] * s.aperture).addScaledVector(camUp, lens[1] * s.aperture);
  }
  cam.position.copy(eye);
  const m = new THREE.Matrix4().lookAt(eye, focusPoint, camUp);
  cam.quaternion.setFromRotationMatrix(m);
  cam.up.copy(camUp);
  // Aiming every lens sample at the shared focus point keeps the focus plane
  // registered (rotation-based thin lens, accurate for small apertures).
  cam.setViewOffset(width, height, jitter[0], jitter[1], width, height);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
}
