import assert from "assert"
import { app, h, text } from "../index.js"
import { mount, nextFrame } from "./dom.js"
import { t } from "twist"

const frame = nextFrame
const done = (resolve, name) => resolve(t(name, []))

export default [
  t("performance", [
    // 渲染工作量与组件数量成线性关系：比较 50 与 200 个组件的归一化单组件开销。
    new Promise((resolve) => {
      const sizes = [50, 200]
      const ratios = []
      let previous = null

      Promise.all(
        sizes.map(
          (count) =>
            new Promise((resolveSize) => {
              const node = mount()
              const dispatch = app({
                node,
                init: { n: 0 },
                view: (state) => {
                  const rows = []
                  for (let i = 0; i < count; i++) {
                    rows.push(
                      h("li", { key: i }, [text("r" + i + "-" + state.n)])
                    )
                  }
                  return h("ul", {}, rows)
                },
              })
              frame().then(async () => {
                const started = process.hrtime.bigint()
                for (let round = 0; round < 20; round++) {
                  dispatch((state) => ({ n: state.n + 1 }))
                  await frame()
                }
                const elapsed = Number(process.hrtime.bigint() - started)
                resolveSize({ count, elapsed })
              })
            })
        )
      ).then((results) => {
        for (const result of results) {
          if (previous) {
            ratios.push(
              result.elapsed / result.count / (previous.elapsed / previous.count)
            )
          }
          previous = result
        }
        // 归一化的每节点开销应基本恒定（放宽到 3 倍以容纳测量噪声），
        // 若是 O(n^2)，该比值会随规模放大约 4 倍。
        assert.ok(ratios[0] > 0 && ratios[0] < 3)
        done(resolve, "render cost stays proportional to component count")
      })
    }),
  ]),
]
