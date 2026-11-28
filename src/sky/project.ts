/**
 * Sky geometry: J2000 vectors → horizontal coordinates for a place and time,
 * and the stereographic "dome" projection used by the planetarium.
 */
import { Rotation_EQJ_HOR, type AstroTime } from 'astronomy-engine'
import type { LatLon } from '../lib/geo'
import { clamp, interpolate, mod, rgbRamp } from '../lib/math'
import { observer } from './astro'

export type Matrix = number[][]

/** Rotation from J2000 equatorial to the local horizon (includes precession). */
export function eqjToHor(place: LatLon, t: AstroTime): Matrix {
  return Rotation_EQJ_HOR(t, observer(place)).rot
}

/**
 * Altitude/azimuth (degrees) of a J2000 unit vector. astronomy-engine's
 * horizontal frame is x = north, y = west, z = zenith; azimuth runs
 * from north through east.
 */
export function horizontal(rot: Matrix, v: [number, number, number]): { alt: number; az: number } {
  // astronomy-engine stores rotation matrices as rot[column][row].
  const x = rot[0][0] * v[0] + rot[1][0] * v[1] + rot[2][0] * v[2]
  const y = rot[0][1] * v[0] + rot[1][1] * v[1] + rot[2][1] * v[2]
  const z = rot[0][2] * v[0] + rot[1][2] * v[1] + rot[2][2] * v[2]
  const alt = (Math.asin(clamp(z, -1, 1)) * 180) / Math.PI
  const az = mod((Math.atan2(-y, x) * 180) / Math.PI, 360)
  return { alt, az }
}

export interface DomeView {
  cx: number
  cy: number
  /** Radius of the horizon circle in pixels at zoom 1. */
  radius: number
  zoom: number
  /** Azimuth shown at the top of the dome, degrees. */
  rotation: number
}

/**
 * Stereographic projection centred on the zenith. Looking up, north at the
 * top puts east on the left, as on any sky chart.
 */
export function project(view: DomeView, alt: number, az: number): { x: number; y: number } {
  const zenithDist = ((90 - alt) * Math.PI) / 180
  const r = view.radius * view.zoom * Math.tan(zenithDist / 2) // tan(45°) = 1 at the horizon
  const a = ((az - view.rotation) * Math.PI) / 180
  return { x: view.cx - r * Math.sin(a), y: view.cy - r * Math.cos(a) }
}

/** Inverse of `project`: screen point → altitude/azimuth. */
export function unproject(view: DomeView, x: number, y: number): { alt: number; az: number } {
  const dx = view.cx - x
  const dy = view.cy - y
  const r = Math.hypot(dx, dy) / (view.radius * view.zoom)
  const alt = 90 - (2 * Math.atan(r) * 180) / Math.PI
  const az = mod((Math.atan2(dx, dy) * 180) / Math.PI + view.rotation, 360)
  return { alt, az }
}

/** Faintest magnitude visible for a given Sun altitude (dark sky, no light pollution). */
export function limitingMagnitude(sunAlt: number): number {
  return interpolate(
    [
      [-18, 6.5], // astronomical twilight ends: the full dark sky
      [-12, 4], // nautical twilight
      [-6, 1.5], // civil twilight
      [0, -2], // daylight: only the Moon, Venus, Jupiter at a push
    ],
    sunAlt,
  )
}

/** Sky background colour for a given Sun altitude. */
export const skyColor = rgbRamp([
  [-18, [4, 6, 14]],
  [-12, [10, 16, 36]],
  [-6, [28, 42, 84]],
  [0, [70, 100, 160]],
  [10, [96, 150, 210]],
])
