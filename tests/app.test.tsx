import { test, expect } from "@solidrt/test"

//Usually you import dependencies at the top, this is an exception
test("the studio mounts with its preview overlays", async app => {
  let root = await app.load(() => import("@/index.tsx"))
  expect(root.find({ text: "LIVE MIX" }).visible).toBe(true)
  expect(root.find({ text: "Tears of Steel" }).visible).toBe(true)
})
