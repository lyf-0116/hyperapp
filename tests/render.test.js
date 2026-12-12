import assert from "assert"
import { app, h, text } from "../index.js"
import { mount, nextFrame } from "./dom.js"
import { t } from "twist"

const frame = nextFrame
const done = (resolve, name) => resolve(t(name, []))

export default [
  t("rendering", [
    new Promise((resolve) => {
      let renders = 0
      const node = mount()
      const dispatch = app({
        node,
        init: { a: 0, b: 0, c: 0 },
        view: (state) => {
          renders++
          return h("div", {}, [text(`${state.a}${state.b}${state.c}`)])
        },
      })

      frame()
        .then(() => {
          renders = 0
          dispatch((state) => ({ ...state, a: 1 }))
          dispatch((state) => ({ ...state, b: 2 }))
          dispatch((state) => ({ ...state, c: 3 }))
          assert.strictEqual(renders, 0)
          return frame()
        })
        .then(() => {
          assert.strictEqual(renders, 1)
          assert.strictEqual(node.host.textContent, "123")
          done(resolve, "coalesce synchronous dispatches into one render")
        })
    }),

    new Promise((resolve) => {
      const seen = []
      const node = mount()
      const dispatch = app({
        node,
        init: { a: 0, b: 0, c: 0 },
        view: (state) => {
          seen.push(`${state.a}${state.b}${state.c}`)
          return h("div", {}, [text(`${state.a}${state.b}${state.c}`)])
        },
      })

      frame()
        .then(() => {
          dispatch((state) => ({ ...state, a: 1 }))
          dispatch((state) => ({ ...state, b: 2 }))
          dispatch((state) => ({ ...state, c: 3 }))
          return frame()
        })
        .then(() => {
          assert.strictEqual(seen.includes("100"), false)
          assert.strictEqual(seen.includes("120"), false)
          assert.strictEqual(seen[seen.length - 1], "123")
          done(resolve, "never paint an intermediate frame")
        })
    }),

    new Promise((resolve) => {
      const Inc = (state) => ({ ...state, n: state.n + 1 })
      const node = mount()
      app({
        node,
        init: { n: 0 },
        view: (state) =>
          h("button", { onclick: Inc }, [text("n=" + state.n)]),
      })

      frame()
        .then(() => {
          node.host.querySelector("button").click()
          return frame()
        })
        .then(() => {
          assert.strictEqual(node.host.textContent, "n=1")
          done(resolve, "re-render when an event listener changes state")
        })
    }),

    new Promise((resolve) => {
      const node = mount()
      const dispatch = app({
        node,
        init: { n: 0 },
        view: (state) => h("div", {}, [text(String(state.n))]),
      })

      frame()
        .then(async () => {
          for (let i = 0; i < 25; i++) {
            dispatch((state) => ({ n: state.n + 1 }))
            await frame()
          }
        })
        .then(() => {
          assert.strictEqual(node.host.textContent, "25")
          done(resolve, "keep rendering across many update rounds")
        })
    }),
  ]),
]
