import assert from "assert"
import { app, h } from "../index.js"
import { every } from "../packages/time/index.js"
import { mount, nextFrame } from "./dom.js"
import { t } from "twist"

const frame = nextFrame
const done = (resolve, name) => resolve(t(name, []))

// This file is intentionally self-contained: it wraps the global timer
// functions, so it must not run concurrently with another file doing the same.
export default [
  t("real timers", [
    new Promise((resolve) => {
      let active = 0
      const realSetInterval = global.setInterval
      const realClearInterval = global.clearInterval
      global.setInterval = (...args) => {
        active++
        return realSetInterval(...args)
      }
      global.clearInterval = (id) => {
        active--
        return realClearInterval(id)
      }

      const Tick = (state) => ({ ...state, n: (state.n || 0) + 1 })

      Promise.all(
        Array.from({ length: 100 }, () => {
          const node = mount()
          const dispatch = app({
            node,
            init: { live: true },
            view: () => h("div", {}, []),
            subscriptions: (state) => [state.live && every(60_000, Tick)],
          })
          return frame().then(() => {
            dispatch(null)
            return frame()
          })
        })
      ).then(() => {
        global.setInterval = realSetInterval
        global.clearInterval = realClearInterval
        assert.strictEqual(active, 0)
        done(resolve, "100 visits clear every real setInterval")
      })
    }),
  ]),
]
