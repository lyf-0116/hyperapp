import assert from "assert"
import { app, h, text } from "../index.js"
import { request } from "../packages/request/index.js"
import { mount, nextFrame, tick } from "./dom.js"
import { t } from "twist"

const frame = nextFrame
const done = (resolve, name) => resolve(t(name, []))

// A fetch double whose responses are released explicitly and in any order.
const controllableFetch = () => {
  const pending = new Map()
  const fetcher = (url) =>
    new Promise((resolve) => {
      pending.set(url, () =>
        resolve({ text: () => Promise.resolve(url) })
      )
    })
  return {
    fetcher,
    resolve: (url) => pending.get(url)(),
  }
}

const failingFetch = (url) =>
  Promise.reject(new Error(url))

export default [
  t("request effect", [
    new Promise((resolve) => {
      const http = controllableFetch()
      const Got = (state, { data }) => ({ ...state, user: data })
      const Load = (state, id) => [
        state,
        request({
          key: "user-a",
          url: id,
          action: Got,
          fetcher: http.fetcher,
        }),
      ]

      const node = mount()
      const dispatch = app({
        node,
        init: { user: "" },
        view: (state) => h("div", {}, [text(state.user)]),
      })

      frame()
        .then(() => {
          dispatch(Load, "/old")
          dispatch(Load, "/new")
          http.resolve("/old")
          return Promise.resolve()
        })
        .then(() => http.resolve("/new"))
        .then(tick)
        .then(() => {
          assert.strictEqual(node.host.textContent, "/new")
          done(resolve, "keep the newest response when an old one is late")
        })
    }),

    new Promise((resolve) => {
      const http = controllableFetch()
      let dispatches = 0
      const Got = (state, { data }) => {
        dispatches++
        return { ...state, user: data }
      }
      const Load = (state, id) => [
        state,
        request({
          key: "user-b",
          url: id,
          action: Got,
          fetcher: http.fetcher,
        }),
      ]

      const node = mount()
      const dispatch = app({
        node,
        init: { user: "" },
        view: (state) => h("div", {}, [text(state.user)]),
      })

      frame()
        .then(() => {
          dispatch(Load, "/old")
          dispatch(Load, "/new")
          http.resolve("/old")
          return Promise.resolve()
        })
        .then(() => http.resolve("/new"))
        .then(tick)
        .then(() => {
          assert.strictEqual(dispatches, 1)
          done(resolve, "skip dispatching a stale request")
        })
    }),

    new Promise((resolve) => {
      const Failed = (state, error) => ({ ...state, error: error.message })
      const Load = (state, id) => [
        state,
        request({
          key: "user-c",
          url: id,
          action: () => state,
          error: Failed,
          fetcher: failingFetch,
        }),
      ]

      const node = mount()
      const dispatch = app({
        node,
        init: { error: "" },
        view: (state) => h("div", {}, [text(state.error)]),
      })

      frame()
        .then(() => dispatch(Load, "boom"))
        .then(tick)
        .then(() => {
          assert.strictEqual(node.host.textContent, "boom")
          done(resolve, "route the latest failure to the error action")
        })
    }),
  ]),
]
