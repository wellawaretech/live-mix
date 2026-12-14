# Live Mix

A live video pipeline on one device. A film streams from Wikimedia Commons
and the front camera is laid over it in a round bubble. The mixed picture is
encoded live and played back behind the UI as the program, a fraction of a
second behind the preview.

![Live Mix: the program fills the screen, with the preview tile (film, camera bubble and controls) at the bottom left](live-mix.jpg)

> This is a demo application for [SolidRT](https://solidrt.com). It
> exists to show what SolidRT can do, and building it is how SolidRT itself
> gets tested and pushed forward: gaps found here become fixes upstream.

## Download

An Android (arm64) APK from the [latest release](https://github.com/wellawaretech/live-mix/releases/latest):
[live-mix-android-arm64.apk](https://github.com/wellawaretech/live-mix/releases/latest/download/live-mix-android-arm64.apk)

The APK is signed with a development key. Allow installs from unknown
sources to sideload it.

Releases are built by [.github/workflows/release.yml](.github/workflows/release.yml)
when a `v*` tag is pushed.

## The pipeline

1. Source: the [Tears of Steel](https://mango.blender.org) 360p VP9
   transcode, streamed from Wikimedia Commons and decoded in software into a
   texture.
2. Preview: the film and the front camera, composited in a laid-out view
   (the tile at the bottom left).
3. Encode: that view is recorded live, picture only, at 640x286, 30 fps and
   1 Mbps (VP8/VP9).
4. Program: the encoded bytes are played back 0.2 s behind the newest frame.
   On Android that is the platform's video plane (hardware decode, composited
   fullscreen beneath the UI). Elsewhere there is no plane, so a texture
   player draws it.

The pipeline is sized for a low-end tablet (tested on a Galaxy Tab A7,
SM-T500).

## Controls

- Drag the tile to move it. The encoder pauses while it moves, because the
  recorder's crop does not yet follow a moving box in step with the frame it
  reads.
- Drag the camera bubble to move it inside the picture. The encoder keeps
  running.
- The buttons under the picture go to the start of the film, play or pause,
  and turn the camera on or off. Space also plays and pauses.

The border and the control strip sit outside the recorded box, so they never
reach the encode. Anything painted over the recorded box would.

## Development

```sh
bun install
bun run dev       # dev server (on the LAN) plus a local window
bun run android   # the same app on a connected Android device
bun run check     # typecheck
bun run test      # tests
```

The app needs network access for the stream, and camera permission for the
bubble.

## Layout

- [src/index.tsx](src/index.tsx): the screen - preview tile, overlays,
  controls, and the program behind them
- [src/program.ts](src/program.ts): records a node live and plays the
  encoded bytes back, on the video plane or a texture player
- [src/drag.ts](src/drag.ts): a translate drag clamped to an area, used for
  the tile and the bubble
- [src/film.ts](src/film.ts): the film's metadata and its Commons stream URL
- [tests/](tests/): `bun run test`

## Building

`bun run pack` builds a single-file executable into `dist/` that runs
without the dev server. `bun run pack --apk` builds an Android APK instead.

## Credits

Tears of Steel © Blender Foundation, [mango.blender.org](https://mango.blender.org),
under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), streamed
from Wikimedia Commons.

## License

Live Mix is under the [MIT license](LICENSE). The film is not part of this
repository; it streams under its own license (see Credits).
