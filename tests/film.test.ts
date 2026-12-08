import { test, expect } from "flux:test"
import { formatClock, sourceUrl } from "../src/film"

test("sourceUrl points at the Commons VP9 transcode", () => {
  expect(sourceUrl("360p")).toBe(
    "https://upload.wikimedia.org/wikipedia/commons/transcoded/1/10/Tears_of_Steel_in_4k_-_Official_Blender_Foundation_release.webm/Tears_of_Steel_in_4k_-_Official_Blender_Foundation_release.webm.360p.vp9.webm",
  )
})

test("formatClock shows minutes, seconds and tenths", () => {
  expect(formatClock(0)).toBe("0:00.0")
  expect(formatClock(65.47)).toBe("1:05.4")
  expect(formatClock(-3)).toBe("0:00.0")
})
