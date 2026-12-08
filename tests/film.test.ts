import { test, expect } from "flux:test"
import { sourceUrl } from "../src/film"

test("sourceUrl points at the Commons VP9 transcode", () => {
  expect(sourceUrl("360p")).toBe(
    "https://upload.wikimedia.org/wikipedia/commons/transcoded/1/10/Tears_of_Steel_in_4k_-_Official_Blender_Foundation_release.webm/Tears_of_Steel_in_4k_-_Official_Blender_Foundation_release.webm.360p.vp9.webm",
  )
})
