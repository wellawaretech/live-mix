// The film the studio streams: a CC-licensed Blender open movie, served by
// Wikimedia Commons as server-side VP9 + Opus WebM transcodes (byte-range
// capable, so the player can seek). Plain data, no @solidrt imports.

export type Quality = "240p" | "360p" | "480p" | "720p"

// Tears of Steel: 24 fps transcodes with stereo Opus. (Sintel's are 48 fps,
// twice the software-decode work for the same film time - too much for a
// low-end tablet next to the camera and the encoder.)
export const film = {
  title: "Tears of Steel",
  /** Shown after the title in the on-screen credit. */
  license: "© Blender Foundation · CC BY 3.0",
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
