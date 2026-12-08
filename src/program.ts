// The program chain: record a laid-out node live (picture only), and play the
// encoded bytes back. On Android the playback goes to the platform's video
// plane (hardware decode, composited fullscreen beneath the UI); elsewhere
// there is no plane, so it falls back to a texture player the UI draws.
//
// Call inside an owned scope (a component body): the chain is torn down when
// the owner is disposed.

import { createSignal, onCleanup } from "@solidjs/signals"
import type { TextureId } from "flux:gpu"
import { platform } from "flux:process"
import { open, record, type Recording, type VideoPlane, type VideoPlayer } from "flux:video"

export type ProgramStatus =
  | { stage: "idle" }
  | { stage: "starting" }
  | { stage: "live"; codec: string; plane: boolean }
  | { stage: "error"; where: "encoder" | "program"; message: string }

export type ProgramOptions = {
  width: number
  height: number
  videoBitrate: number
  frameRate: number
  /** Seconds the program plays behind the newest encoded frame (floor 0.15). */
  latency: number
}

export function createProgram(options: ProgramOptions) {
  let [status, setStatus] = createSignal<ProgramStatus>({ stage: "idle" })
  let [texture, setTexture] = createSignal<TextureId | undefined>(undefined)
  let rec: Recording | undefined
  let player: VideoPlayer | VideoPlane | undefined
  let run = 0
  let disposed = false

  function teardown() {
    run++
    player?.close()
    player = undefined
    rec?.stop().catch(() => {})
    rec = undefined
    setTexture(undefined)
  }

  function describe(e: unknown): string {
    if (e instanceof Error) return "kind" in e ? `${(e as { kind: string }).kind}: ${e.message}` : e.message
    return String(e)
  }

  /** Start (or restart) the chain recording the node `nodeId`, which must be laid out. */
  async function start(nodeId: number) {
    teardown()
    let mine = run
    let stale = () => disposed || mine !== run
    setStatus({ stage: "starting" })

    let recording: Recording
    try {
      recording = await record(
        { video: { node: nodeId } },
        {
          width: options.width,
          height: options.height,
          videoBitrate: options.videoBitrate,
          frameRate: options.frameRate,
        },
      )
    } catch (e) {
      if (!stale()) setStatus({ stage: "error", where: "encoder", message: describe(e) })
      return
    }
    if (stale()) {
      recording.stop().catch(() => {})
      return
    }
    rec = recording

    let plane = platform === "android"
    let opened: VideoPlayer | VideoPlane
    try {
      opened = plane
        ? await open(recording.readable!, { present: "plane", fit: "contain", latency: options.latency })
        : await open(recording.readable!, { latency: options.latency })
    } catch (e) {
      if (!stale()) setStatus({ stage: "error", where: "program", message: describe(e) })
      return
    }
    if (stale()) {
      opened.close()
      return
    }
    player = opened
    if (!plane) setTexture((opened as VideoPlayer).texture)
    opened.play()
    setStatus({ stage: "live", codec: recording.codec ?? "?", plane })
    opened.failed.then((failure) => {
      if (failure && !stale()) setStatus({ stage: "error", where: "program", message: describe(failure) })
    })
  }

  onCleanup(() => {
    // No signal writes here: the owner is going away.
    disposed = true
    run++
    player?.close()
    rec?.stop().catch(() => {})
  })

  return {
    status,
    /** The program picture when it is a texture player (no plane), else undefined. */
    texture,
    start,
    /**
     * Stop taking frames (the program holds its last one) until `resume`.
     * For while the recorded node moves: the recorder's crop of the window
     * does not follow a moving box in step with the frame it reads, so the
     * picture would wobble.
     */
    pause: () => rec?.pause(),
    resume: () => rec?.resume(),
    /** Seconds encoded so far (plain read). */
    encoded: () => rec?.duration() ?? 0,
    /** Whether the program player waits for bytes (plain read). */
    buffering: () => player?.buffering() ?? false,
    /** Encoder failure, if one stopped the recording (plain read). */
    encoderError: () => rec?.error(),
  }
}
