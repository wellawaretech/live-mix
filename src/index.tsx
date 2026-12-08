// Live Mix: a live video pipeline on one device.
//
//   Commons VP9 stream -> texture player (software decode)
//   + front camera      -> composited in the PREVIEW monitor (a laid-out view)
//   -> recorded live (picture only, VP8/VP9 encode)
//   -> played back as PROGRAM: Android's fullscreen video plane (hardware
//      decode, beneath the UI), or a texture player where there is no plane.

import { createMemo, createSignal, Show, type ParentProps } from "solid-js"
import { createPan, getBoundingBox, onFrame, onLayout, render, safeArea, windowSize } from "@solidrt/core"
import { createCamera } from "@solidrt/core/camera"
import { createVideo } from "@solidrt/core/video"
import { film, sourceUrl } from "./film"
import { createProgram } from "./program"

// One fixed mode, sized for a low-end tablet: a 360p source, a 640x286 encode.
const SOURCE_QUALITY = "360p"
const CREDIT_MS = 8000
const RESUME_AFTER_DRAG_MS = 100
// The control strip's design size (points) and its button size within it:
// the tablet's layout, scaled to the tile's width everywhere else.
const STRIP_DESIGN: [number, number] = [600, 64]
const STRIP_BUTTON = 48
// The encode has the film's own shape, so nothing is cropped or letterboxed.
const ENCODE = { width: 640, height: 286, videoBitrate: 1_000_000, frameRate: 30, latency: 0.2 }

const BG = "#0b0f17"
const ACCENT = "#e5484d"
const MUTED = "#8b93a7"
const BORDER = 4
// The frame around the picture and the control strip: 75% opaque.
const BORDER_COLOR = "rgba(58, 66, 86, 0.75)"

// Icons on a 24x24 grid.
const ICON = {
  play: "M8 5v14l11-7z",
  pause: "M6 5h4v14H6zM14 5h4v14h-4z",
  camera: "M3 7h12v10H3zM16 10.5l5-3.5v10l-5-3.5z",
  slash: "M3 3L21 21",
  toStart: "M6 5h2.5v14H6zM10 12l9-7v14z",
}

/** A round icon button. Layout component; the icon is drawn on a 24x24 grid. */
function IconButton(props: ParentProps<{ size: number; onPress: () => void }>) {
  return (
    <view
      width={props.size}
      height={props.size}
      alignItems="center"
      justifyContent="center"
      onPointerDown={(e) => {
        // A press on a button is not the start of a drag of the tile.
        e.stopPropagation()
        props.onPress()
      }}
    >
      <view width={props.size * 0.8} height={props.size * 0.8} designSize={[24, 24]}>
        {props.children}
      </view>
    </view>
  )
}

/**
 * The front camera in a round, mirrored bubble, laid out at the picture's
 * bottom-right and moved from there by `x`/`y`. Layout component.
 */
function CameraBubble(props: {
  size: number
  x: number
  y: number
  handlers: object
  /** Receives the bubble's node, for measuring it. */
  onNode: (node: { id: number }) => void
}) {
  let cam = createCamera({ facing: "front", width: 320, height: 240 })
  return (
    <view
      position="absolute"
      right={14}
      bottom={14}
      width={props.size}
      height={props.size}
      scaleX={-1}
      x={props.x}
      y={props.y}
      ref={(el) => props.onNode(el)}
      {...props.handlers}
    >
      <d-oval color="#000" />
      <Show when={cam.texture()}>{(t) => <d-texture src={t()} fit="cover" radius={props.size / 2} />}</Show>
      <d-oval color="#ffffff" drawStyle="stroke" strokeWidth={3} />
      <Show when={cam.error()}>
        {(e) => (
          <view flex={1} alignItems="center" justifyContent="center" padding={8} scaleX={-1}>
            <text color={ACCENT} fontSize={12} textAlign="center">
              {e().message}
            </text>
          </view>
        )}
      </Show>
    </view>
  )
}

function App() {
  let [cameraOn, setCameraOn] = createSignal(true)
  let [playing, setPlaying] = createSignal(true)
  let [blink, setBlink] = createSignal(true)
  let [creditShown, setCreditShown] = createSignal(true)
  let readyAt = -1

  let video = createVideo(sourceUrl(SOURCE_QUALITY), { autoplay: true })
  let togglePlay = () => (video.playing() ? video.pause() : video.play())
  let restartFilm = () => {
    video.seek(0)
    video.play()
  }

  let program = createProgram(ENCODE)
  let planeLive = createMemo(() => {
    let s = program.status()
    return s.stage === "live" && s.plane
  })

  // The recorded node must have a box before record() opens: start on the
  // first layout that gives it one.
  let monitor: { id: number } | undefined
  let started = false
  onLayout(() => {
    if (started || !monitor) return
    let box = getBoundingBox(monitor)
    if (box && box.width > 0 && box.height > 0) {
      started = true
      program.start(monitor.id)
    }
  })

  // The tile is draggable: an x/y translate on top of its laid-out place
  // (bottom-left), clamped so the whole tile (picture and control strip)
  // stays inside the window. The recording follows the picture's painted
  // box wherever it goes.
  let [offset, setOffset] = createSignal({ x: 0, y: 0 })
  let tile: { id: number } | undefined
  let bounds = { minX: 0, maxX: 0, minY: 0, maxY: 0 }
  // While the tile moves, the encoder is paused: the recorder's crop of the
  // window does not track a moving box in step with the frame it reads, so
  // the program would wobble. It resumes a moment after the tile settles.
  let resumeTimer: ReturnType<typeof setTimeout> | undefined
  let settleTile = () => {
    clearTimeout(resumeTimer)
    resumeTimer = setTimeout(() => program.resume(), RESUME_AFTER_DRAG_MS)
  }
  let pan = createPan({
    onPanEnd: settleTile,
    onPanCancel: settleTile,
    onPanStart: () => {
      clearTimeout(resumeTimer)
      program.pause()
      let box = tile && getBoundingBox(tile)
      if (!box) return
      let o = offset()
      let baseX = box.x - o.x
      let baseY = box.y - o.y
      let win = windowSize()
      bounds = { minX: -baseX, maxX: win.width - box.width - baseX, minY: -baseY, maxY: win.height - box.height - baseY }
    },
    onPanMove: (dx, dy) =>
      setOffset((o) => ({
        x: Math.min(bounds.maxX, Math.max(bounds.minX, o.x + dx)),
        y: Math.min(bounds.maxY, Math.max(bounds.minY, o.y + dy)),
      })),
  })

  // The camera bubble is draggable inside the picture: an x/y translate from
  // its laid-out corner (bottom-right), clamped to the picture's box. Its pan
  // sits inside the tile's, so a drag that starts on the bubble moves the
  // bubble, anywhere else the whole tile. The recorded box does not move, so
  // the encoder keeps running.
  let [bubbleOffset, setBubbleOffset] = createSignal({ x: 0, y: 0 })
  let bubble: { id: number } | undefined
  let bubbleBounds = { minX: 0, maxX: 0, minY: 0, maxY: 0 }
  let bubblePan = createPan({
    onPanStart: () => {
      let pic = monitor && getBoundingBox(monitor)
      let box = bubble && getBoundingBox(bubble)
      if (!pic || !box) return
      let o = bubbleOffset()
      let baseX = box.x - o.x - pic.x
      let baseY = box.y - o.y - pic.y
      bubbleBounds = {
        minX: -baseX,
        maxX: pic.width - box.width - baseX,
        minY: -baseY,
        maxY: pic.height - box.height - baseY,
      }
    },
    onPanMove: (dx, dy) =>
      setBubbleOffset((o) => ({
        x: Math.min(bubbleBounds.maxX, Math.max(bubbleBounds.minX, o.x + dx)),
        y: Math.min(bubbleBounds.maxY, Math.max(bubbleBounds.minY, o.y + dy)),
      })),
  })

  let start = -1
  onFrame((tick) => {
    if (start < 0) start = tick
    // The LIVE badge blinks hard on/off once a second while on air.
    let on = program.status().stage !== "live" || Math.floor((tick - start) / 500) % 2 === 0
    if (on !== blink()) setBlink(on)
    // The credit shows for CREDIT_MS once the film is on screen, then fades.
    if (readyAt < 0 && video.ready()) readyAt = tick
    let credit = readyAt < 0 || tick - readyAt < CREDIT_MS
    if (credit !== creditShown()) setCreditShown(credit)
    // playing() is a plain read: mirror it for the play/pause icon.
    let isPlaying = video.playing()
    if (isPlaying !== playing()) setPlaying(isPlaying)
  })

  let monitorWidth = createMemo(() => Math.round(Math.max(320, windowSize().width * 0.45)))
  let errorText = createMemo(() => {
    let e = video.error()
    if (e) return `source ${e.kind}: ${e.message}`
    let s = program.status()
    return s.stage === "error" ? `${s.where} failed - ${s.message}` : undefined
  })

  return (
    <window title="Live Mix" onKeyDown={(e) => e.key === " " && togglePlay()}>
      {/* Over a live plane the window stays unpainted, so the plane shows through. */}
      <Show when={!planeLive()}>
        <d-rect color={BG} />
      </Show>
      <Show when={program.texture()}>{(t) => <d-texture src={t()} fit="contain" />}</Show>

      <view
        flex={1}
        padding={24}
        paddingTop={24 + safeArea().top}
        paddingBottom={24 + safeArea().bottom}
        justifyContent="flex-end"
        alignItems="flex-start"
      >
        {/* The draggable tile: the recorded picture, with the controls as a
            sibling overlay on top of it (not inside the recorded node). */}
        <view ref={(el) => (tile = el)} width={monitorWidth()} x={offset().x} y={offset().y} {...pan.handlers}>
        {/* The border: a frame around the recorded node, outside its box, so
            it shows on screen but is not encoded. */}
        <view padding={BORDER}>
        <d-rect color={BORDER_COLOR} radius={[12, 12, 0, 0]} />
        {/* The recorded node. */}
        <view ref={(el) => (monitor = el)} width="100%" aspectRatio={film.aspect} overflow="hidden">
          <d-rect color="#000" />
          <Show when={video.texture()}>{(t) => <d-texture src={t()} fit="contain" />}</Show>
          <Show when={!video.ready() && !video.error()}>
            <view flex={1} alignItems="center" justifyContent="center">
              <text color={MUTED} fontSize={16}>
                connecting to Wikimedia Commons…
              </text>
            </view>
          </Show>
          <Show when={errorText()}>
            {(e) => (
              <view flex={1} alignItems="center" justifyContent="center" padding={16}>
                <text color={ACCENT} fontSize={15} textAlign="center">
                  {e()}
                </text>
              </view>
            )}
          </Show>
          <view
            position="absolute"
            opacity={blink() ? 1 : 0}
            left={14}
            top={14}
            flexDirection="row"
            alignItems="center"
            gap={8}
            paddingLeft={10}
            paddingRight={10}
            paddingTop={5}
            paddingBottom={5}
          >
            <d-rect color={ACCENT} radius={6} />
            <oval width={8} height={8} color="#fff" />
            <text color="#fff" fontSize={14} fontWeight={800}>
              LIVE MIX
            </text>
          </view>
          {/* The credit, top-right. Its slot starts right of the LIVE badge,
              so on a narrow picture it wraps instead of covering the badge. */}
          <view
            position="absolute"
            opacity={creditShown() ? 1 : 0}
            transition={{ opacity: { duration: 800, curve: "ease-in-out" } }}
            left={140}
            right={14}
            top={14}
            alignItems="flex-end"
          >
            <view paddingLeft={12} paddingRight={12} paddingTop={6} paddingBottom={6}>
              <d-rect color="rgba(0,0,0,0.6)" radius={6} />
              <text color="#fff" fontSize={15} fontWeight={700} textAlign="right">
                {film.title}
                <span color="#c8cdd9" fontWeight={400}>{" · © Blender Foundation · CC BY 3.0"}</span>
              </text>
            </view>
          </view>
          <Show when={cameraOn()}>
            <CameraBubble
              size={Math.round(monitorWidth() * 0.2)}
              x={bubbleOffset().x}
              y={bubbleOffset().y}
              handlers={bubblePan.handlers}
              onNode={(el) => (bubble = el)}
            />
          </Show>
        </view>
        </view>
          {/* Controls: a strip under the recorded node, outside its box, so
              they never reach the encode. It moves with the tile. Laid out
              once at STRIP_DESIGN and scaled to the tile's width, so it keeps
              the same proportions (one line) on every screen. */}
          <view width="100%" aspectRatio={STRIP_DESIGN[0] / STRIP_DESIGN[1]}>
            <d-rect color={BORDER_COLOR} radius={[0, 0, 12, 12]} />
            <view flex={1} designSize={STRIP_DESIGN}>
            <view flex={1} flexDirection="row" alignItems="center" gap={12} paddingLeft={14} paddingRight={16}>
            {/* Go to start: back to the beginning of the film. */}
            <IconButton size={STRIP_BUTTON} onPress={restartFilm}>
              <d-path d={ICON.toStart} color="#fff" />
            </IconButton>
            <IconButton size={STRIP_BUTTON} onPress={togglePlay}>
              <d-path d={playing() ? ICON.pause : ICON.play} color="#fff" />
            </IconButton>
            <IconButton size={STRIP_BUTTON} onPress={() => setCameraOn((on) => !on)}>
              <d-path d={ICON.camera} color="#fff" />
              <Show when={!cameraOn()}>
                <d-path d={ICON.slash} color={ACCENT} drawStyle="stroke" strokeWidth={2.5} />
              </Show>
            </IconButton>
            {/* The tagline, pushed to the right end of the strip. */}
            <text flex={1} minWidth={0} textAlign="right" color="#e3e7f0" fontSize={24} fontWeight={600}>
              Decode. Mix. Encode. Play.
            </text>
            </view>
            </view>
          </view>
        </view>
      </view>
    </window>
  )
}

render(() => <App />)
