// The film the studio streams: a CC-licensed Blender open movie, served by
// Wikimedia Commons as server-side VP9 + Opus WebM transcodes (byte-range
// capable, so the player can seek). Plain data, no @solidrt imports.

export const QUALITIES = ["240p", "360p", "480p", "720p"] as const
export type Quality = (typeof QUALITIES)[number]

// Tears of Steel: 24 fps transcodes with stereo Opus. (Sintel's are 48 fps,
// twice the software-decode work for the same film time - too much for a
// low-end tablet next to the camera and the encoder.)
export const film = {
  title: "Tears of Steel",
  year: 2012,
  credit: "Tears of Steel © Blender Foundation · mango.blender.org · CC BY 3.0 · via Wikimedia Commons",
  /** The file's hashed path under commons/. */
  path: "1/10",
  file: "Tears_of_Steel_in_4k_-_Official_Blender_Foundation_release.webm",
  /** Picture width / height of the transcodes (360p is 640x286). */
  aspect: 640 / 286,
}

/** The Commons VP9 transcode of the film at `quality`. */
export function sourceUrl(quality: Quality): string {
  return `https://upload.wikimedia.org/wikipedia/commons/transcoded/${film.path}/${film.file}/${film.file}.${quality}.vp9.webm`
}

/** Seconds as m:ss.t (tenths), for the on-air clock and the status readout. */
export function formatClock(seconds: number): string {
  let s = Math.max(0, seconds)
  let m = Math.floor(s / 60)
  let rest = s - m * 60
  let whole = Math.floor(rest)
  let tenth = Math.floor((rest - whole) * 10)
  return `${m}:${String(whole).padStart(2, "0")}.${tenth}`
}
