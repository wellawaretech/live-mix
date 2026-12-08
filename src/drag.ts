// A node dragged by an x/y translate on top of its laid-out place, clamped so
// its box stays inside an area. The node keeps its layout; the drag only adds
// `offset()` as its transform.

import { createSignal } from "solid-js"
import { createPan, getBoundingBox } from "@solidrt/core"

type Rect = { x: number; y: number; width: number; height: number }

export type PanHandlers = ReturnType<typeof createPan>["handlers"]

export function createClampedDrag(options: {
  /**
   * The box the node must stay inside, in the frame getBoundingBox reports
   * the node in. Read at the start of each drag.
   */
  area: () => Rect | null | undefined
  onStart?: () => void
  /** The drag ended or was cancelled. */
  onEnd?: () => void
}) {
  let [offset, setOffset] = createSignal({ x: 0, y: 0 })
  let node: { id: number } | undefined
  let bounds = { minX: 0, maxX: 0, minY: 0, maxY: 0 }
  let clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
  let end = () => options.onEnd?.()

  let pan = createPan({
    onPanStart: () => {
      options.onStart?.()
      let box = node && getBoundingBox(node)
      let area = options.area()
      if (!box || !area) return
      // Where the node sits with no offset, then how far it may move from there.
      let o = offset()
      let baseX = box.x - o.x
      let baseY = box.y - o.y
      bounds = {
        minX: area.x - baseX,
        maxX: area.x + area.width - box.width - baseX,
        minY: area.y - baseY,
        maxY: area.y + area.height - box.height - baseY,
      }
    },
    onPanMove: (dx, dy) =>
      setOffset((o) => ({
        x: clamp(o.x + dx, bounds.minX, bounds.maxX),
        y: clamp(o.y + dy, bounds.minY, bounds.maxY),
      })),
    onPanEnd: end,
    onPanCancel: end,
  })

  return {
    offset,
    handlers: pan.handlers,
    /** Pass as the dragged node's ref, for measuring it. */
    ref: (el: { id: number }) => {
      node = el
    },
  }
}
