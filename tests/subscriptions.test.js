import assert from "assert"
import { app, h } from "../index.js"
import { delay } from "../packages/time/index.js"
import { mount, nextFrame, wait } from "./dom.js"
import { t } from "twist"

const frame = nextFrame
const done = (resolve, name) => resolve(t(name, []))

export default [
  t("subscriptions", [
    new Promise((resolve) => {
      let starts = 0
      let cleanups = 0
      const subscriber = () => {
        starts++
        return () => cleanups++
      }
      const Toggle = (state) => ({ ...state, on: !state.on })

      const node = mount()
      const dispatch = app({
        node,
        init: { on: false },
        view: () => h("div", {}, []),
        subscriptions: (state) => [state.on && [subscriber, {}]],
      })

      for (let i = 0; i < 100; i++) dispatch(Toggle)

      frame().then(() => {
        assert.strictEqual(starts, 50)
        assert.strictEqual(cleanups, 50)
        done(resolve, "cancel and restart without corrupting the list")
      })
    }),

    new Promise((resolve) => {
      let starts = 0
      let cleanups = 0
      const subscriber = () => {
        starts++
        return () => cleanups++
      }

      const node = mount()
      const dispatch = app({
        node,
        init: {},
        view: () => h("div", {}, []),
        subscriptions: () => [[subscriber, {}]],
      })

      frame()
        .then(() => {
          assert.strictEqual(starts, 1)
          dispatch(null)
          return frame()
        })
        .then(() => {
          assert.strictEqual(cleanups, 1)
          done(resolve, "tear down every subscription on destroy")
        })
    }),

    new Promise((resolve) => {
      let starts = 0
      let cleanups = 0
      const subscriber = () => {
        starts++
        return () => cleanups++
      }

      const node = mount()
      const dispatch = app({
        node,
        init: { count: 0 },
        view: () => h("div", {}, []),
        subscriptions: (state) => {
          const list = []
          for (let i = 0; i < state.count; i++) list.push([subscriber, {}])
          return list
        },
      })

      ;(async () => {
        for (let round = 0; round < 40; round++) {
          dispatch({ count: round % 2 === 0 ? 30 : 5 })
          await frame()
        }
      })().then(() => {
        // 同位置同订阅复用，仅在数量增减时启动/清理。
        // 关键不变量：活跃数 = starts - cleanups，始终等于当前 count，最终为 5。
        assert.strictEqual(starts, 505)
        assert.strictEqual(cleanups, 500)
        assert.strictEqual(starts - cleanups, 5)
        done(resolve, "keep subscription bookkeeping bounded")
      })
    }),

    new Promise((resolve) => {
      // 不同订阅函数放在固定槽位，反复切换 props 触发 restart；
      // 每次 state 变更只遍历当前声明的槽位，不依赖历史最大长度。
      let restarts = 0
      const subscriber = (dispatch, props) => {
        restarts++
        return () => {}
      }
      const SIZE = 200
      const node = mount()
      const dispatch = app({
        node,
        init: { gen: 0 },
        view: () => h("div", {}, []),
        subscriptions: (state) => {
          const list = []
          for (let i = 0; i < SIZE; i++) {
            list.push([subscriber, { gen: state.gen, stable: subscriber }])
          }
          return list
        },
      })

      ;(async () => {
        await frame()
        assert.strictEqual(restarts, SIZE)
        for (let gen = 1; gen <= 10; gen++) {
          dispatch({ gen })
          await frame()
        }
      })().then(() => {
        // 初始一轮 + 10 轮变更，每轮恰好重建 SIZE 个，无额外累积。
        assert.strictEqual(restarts, SIZE * 11)
        done(resolve, "subscription diff stays linear per update")
      })
    }),

    new Promise((resolve) => {
      let hits = 0
      const Fire = () => hits++
      const effect = delay(30, Fire)

      const node = mount()
      const dispatch = app({
        node,
        init: { go: false },
        view: () => h("div", {}, []),
        subscriptions: (state) => [state.go && [effect[0], effect[1]]],
      })

      dispatch((state) => ({ ...state, go: true }))
      wait(10)
        .then(() => dispatch((state) => ({ ...state, go: false })))
        .then(() => wait(60))
        .then(() => {
          assert.strictEqual(hits, 0)
          done(resolve, "cancel a pending delay when removed")
        })
    }),

    new Promise((resolve) => {
      let hits = 0
      const Fire = () => hits++
      const Kick = (state) => [state, delay(10, Fire)]

      const node = mount()
      const dispatch = app({
        node,
        init: {},
        view: () => h("div", {}, []),
      })

      frame()
        .then(() => dispatch(Kick))
        .then(() => wait(40))
        .then(() => {
          assert.strictEqual(hits, 1)
          done(resolve, "still fire a plain delay effect")
        })
    }),
  ]),
]
