import * as THREE from 'three';
import { deg } from '../../engine/math';

/**
 * World definition for "What if Earth had rings?".
 * Frame: planet radius = 1, ring/equatorial plane = XZ, north pole = +Y.
 * Azimuth theta is measured in the XZ plane from +X toward +Z.
 */
export const SUN_DECLINATION = deg(16); // northern-summer-like: lit ring face visible from the north
export const SUN_DIR = new THREE.Vector3(Math.cos(SUN_DECLINATION), Math.sin(SUN_DECLINATION), 0).normalize();

/** Camera position from (azimuth deg, horizontal radius, height). */
export const sph = (thetaDeg: number, r: number, y: number) =>
  new THREE.Vector3(r * Math.cos(deg(thetaDeg)), y, r * Math.sin(deg(thetaDeg)));

/** Ground observer: Karakoram range at sunrise. */
export const OBSERVER = (() => {
  const lat = deg(35.8);
  const lonGeo = deg(76.5);
  const sunElev = deg(4.0);
  // solve azimuth so that the local sun elevation equals sunElev on the morning side
  const L = SUN_DIR;
  const a = Math.cos(lat) * Math.cos(SUN_DECLINATION);
  const b = Math.sin(lat) * Math.sin(SUN_DECLINATION);
  const theta = Math.acos((Math.sin(sunElev) - b) / a); // morning terminator lies on +Z side
  const up = new THREE.Vector3(Math.cos(lat) * Math.cos(theta), Math.sin(lat), Math.cos(lat) * Math.sin(theta));
  const east = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), up).normalize();
  const north = new THREE.Vector3().crossVectors(up, east).normalize();
  // geoUV: lon_geo = atan(-z, x) + offset ; choose offset so the observer sits on the Karakoram
  const lonWorld = Math.atan2(-up.z, up.x);
  const lonOffset = lonGeo - lonWorld;
  const sunLocal = new THREE.Vector3(L.dot(east), L.dot(up), -L.dot(north)); // local frame: x=E, y=Up, z=S
  return { lat, theta, up, east, north, lonOffset, sunLocal, thetaDeg: (theta * 180) / Math.PI };
})();

/** Convert a local ENU-style direction (x=east, y=up, z=south) to world. */
export function localToWorld(v: THREE.Vector3) {
  const o = OBSERVER;
  return new THREE.Vector3()
    .addScaledVector(o.east, v.x)
    .addScaledVector(o.up, v.y)
    .addScaledVector(o.north, -v.z);
}
