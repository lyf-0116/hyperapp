import { JSDOM } from "jsdom"

const dom = new JSDOM("<!doctype html><main></main>", {
  pretendToBeVisual: true,
})

const { window } = dom

global.window = window
global.document = window.document

for (const key of [
  "requestAnimationFrame",
  "cancelAnimationFrame",
  "addEventListener",
  "removeEventListener",
  "Event",
  "CustomEvent",
]) {
  global[key] = window[key].bind(window)
}

export const nextFrame = () =>
  new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(resolve))
  )

export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// Drain the microtask queue (promise continuations) before waiting a frame.
export const tick = () =>
  new Promise((resolve) => setTimeout(resolve, 0)).then(nextFrame)

export const mount = () => {
  const host = document.createElement("main")
  const placeholder = document.createElement("div")
  host.appendChild(placeholder)
  document.body.appendChild(host)

  // Hyperapp renders next to the mount node (which acts as a placeholder).
  // Expose the host on the node so tests can read the rendered subtree.
  return Object.assign(placeholder, { host })
}
