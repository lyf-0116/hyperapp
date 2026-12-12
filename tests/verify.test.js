import assert from "assert"
import { app, h, text } from "../index.js"
import { request } from "../packages/request/index.js"
import { mount, nextFrame, tick } from "./dom.js"
import { t } from "twist"

const frame = nextFrame
const done = (resolve, name) => resolve(t(name, []))

export default [
  t("acceptance", [
    // 目标 1：进出页面 100 次，定时器与订阅全部清理干净。
    // 用独立 spy 统计，避免与其他测试文件对全局定时器的包装相互干扰。
    new Promise((resolve) => {
      let starts = 0
      let cleanups = 0
      const intervalLike = () => {
        starts++
        return () => cleanups++
      }

      Promise.all(
        Array.from({ length: 100 }, () => {
          const node = mount()
          const dispatch = app({
            node,
            init: { live: true },
            view: () => h("div", {}, []),
            subscriptions: (state) => [state.live && [intervalLike, {}]],
          })
          return frame().then(() => {
            dispatch(null)
            return frame()
          })
        })
      ).then(() => {
        assert.strictEqual(starts, 100)
        assert.strictEqual(cleanups, 100)
        done(resolve, "100 page visits leave no running timers or subs")
      })
    }),

    // 目标 2：一次更新改三个字段，只渲染一次且无中间帧。
    new Promise((resolve) => {
      const frames = []
      const node = mount()
      const dispatch = app({
        node,
        init: { a: 0, b: 0, c: 0 },
        view: (state) => {
          frames.push(`${state.a}${state.b}${state.c}`)
          return h("div", {}, [text(`${state.a}${state.b}${state.c}`)])
        },
      })
      frame()
        .then(() => {
          frames.length = 0
          dispatch((s) => ({ ...s, a: 1 }))
          dispatch((s) => ({ ...s, b: 2 }))
          dispatch((s) => ({ ...s, c: 3 }))
          return frame()
        })
        .then(() => {
          assert.deepStrictEqual(frames, ["123"])
          done(resolve, "one update renders once with no intermediate frame")
        })
    }),

    // 目标 3：事件监听里改状态，界面立即更新。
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
          done(resolve, "event-driven state change updates the view")
        })
    }),

    // 目标 4：新旧请求乱序返回，以最新请求为准。
    new Promise((resolve) => {
      const pending = new Map()
      const fetcher = (url) =>
        new Promise((res) =>
          pending.set(url, () => res({ text: () => Promise.resolve(url) }))
        )
      const Got = (state, { data }) => ({ ...state, user: data })
      const Load = (state, id) => [
        state,
        request({ key: "acceptance-user", url: id, action: Got, fetcher }),
      ]
      const node = mount()
      const dispatch = app({
        node,
        init: { user: "" },
        view: (state) => h("div", {}, [text(state.user)]),
      })
      frame()
        .then(() => {
          dispatch(Load, "/1")
          dispatch(Load, "/2")
          pending.get("/1")()
          return Promise.resolve()
        })
        .then(() => pending.get("/2")())
        .then(tick)
        .then(() => {
          assert.strictEqual(node.host.textContent, "/2")
          done(resolve, "latest request wins over out-of-order responses")
        })
    }),
  ]),
]
