import React from "./vendor/react-global"
import { createRoot } from "./vendor/react-dom-global"
import feynmanPanelCss from "./generated/feynman-panel-css"

import Notes from "./notes"
import { restoreLinks } from "./utils/tools"

const HOST_ID = "feynotes-shadow-host"
const ROOT_ID = "feynotes-wrapper"
const RESET_STYLE_ID = "feynotes-shadow-reset-style"
const SHADOW_CONTAINER_ID = "feynotes-shadow-root"

// 卡片生成器站点及其输入框：链接 hash 中携带笔记文本，打开后写入输入框生成卡片
const CARD_PAGE_HOST = "note-card-mauve.vercel.app"
const CARD_TEXT_PARAM = "cardText"
const CARD_INPUT_SELECTOR = "#inputText"

const SHADOW_STYLE_RESET = `
:host {
  all: initial !important;
}

:host,
:host * {
  box-sizing: border-box;
}

#${SHADOW_CONTAINER_ID} {
  all: initial;
  display: block;
  position: relative;
  z-index: 2147483647;
}

#${SHADOW_CONTAINER_ID},
#${SHADOW_CONTAINER_ID} * {
  box-sizing: border-box;
}

${feynmanPanelCss}
`

function ensureShadowStyles(shadowRoot: ShadowRoot) {
  let resetStyle = shadowRoot.getElementById(RESET_STYLE_ID) as HTMLStyleElement | null
  if (!resetStyle) {
    resetStyle = document.createElement("style")
    resetStyle.id = RESET_STYLE_ID
    resetStyle.textContent = SHADOW_STYLE_RESET
    shadowRoot.prepend(resetStyle)
  }
}

const getRootContainer = () => {
  const existingHost = document.getElementById(HOST_ID)
  const existingShadowRoot = existingHost?.shadowRoot
  const existingRoot = existingShadowRoot?.getElementById(ROOT_ID)
  if (existingRoot instanceof HTMLElement && existingShadowRoot) {
    ensureShadowStyles(existingShadowRoot)
    return existingRoot
  }

  const shadowHost = document.createElement("feynotes-host")
  shadowHost.id = HOST_ID
  shadowHost.style.all = "initial"
  shadowHost.style.position = "fixed"
  shadowHost.style.inset = "0"
  shadowHost.style.width = "100vw"
  shadowHost.style.height = "100vh"
  shadowHost.style.zIndex = "2147483647"
  shadowHost.style.pointerEvents = "none"

  const shadowRoot = shadowHost.attachShadow({ mode: "open" })

  const shadowContainer = document.createElement("div")
  shadowContainer.id = SHADOW_CONTAINER_ID
  shadowContainer.style.width = "100%"
  shadowContainer.style.height = "100%"
  shadowContainer.style.pointerEvents = "none"

  const rootElement = document.createElement("div")
  rootElement.id = ROOT_ID
  rootElement.className = "feynotes-wrapper"
  rootElement.style.display = "block"
  rootElement.style.pointerEvents = "auto"

  ensureShadowStyles(shadowRoot)
  shadowContainer.appendChild(rootElement)
  shadowRoot.appendChild(shadowContainer);
  (document.body || document.documentElement).appendChild(shadowHost)

  return rootElement
}

let root: ReturnType<typeof createRoot> | null = null
let rootElement: HTMLElement | null = null

function ensureStyles() {
  // Styles are bundled through the content entry so the React mount logic
  // only needs to guard against duplicate renders here.
}

function readTips() {
  if (location.host !== "feedly.com") {
    return
  }

  const keywords = ["笔记", "工具", "哲学", "创新", "经典", "内容", "邮箱", "机器学习", "市值", "思维"]
  const timer = window.setInterval(() => {
    const list = Array.from(document.querySelectorAll<HTMLElement>(".list-entries .content"))
    if (list.length === 0) {
      return
    }

    window.clearInterval(timer)
    list.forEach((item) => {
      const text = item.innerText
      keywords.forEach((keyword) => {
        if (text.includes(keyword) && !item.classList.contains("isHighlight")) {
          item.style.border = "2px solid orange"
          const title = item.querySelector<HTMLAnchorElement>("a.entry__title")
          if (title) {
            title.innerText = `${title.innerText} [${keyword}]`
          }
          const summary = item.querySelector<HTMLElement>("div.summary")
          if (summary) {
            summary.style.maxHeight = "600px"
          }
          item.classList.add("isHighlight")
        }
      })
    })
  }, 1000)
}

function shouldRedirectUrl() {
  if (location.href.startsWith("https://m.thepaper.cn/")) {
    location.href = location.href.replace("https://m.thepaper.cn", "https://thepaper.cn")
    return true
  }

  if (
    location.href.startsWith("https://twitter.com/") &&
    location.href.includes("/status/") &&
    !location.href.includes("?feynman")
  ) {
    location.href = `${location.href}?feynman`
    return true
  }

  return false
}

function canRenderCurrentDocument() {
  const contentType = document.contentType || ""
  return contentType.includes("text/html") || contentType.includes("text/plain")
}

function readCardTextFromUrl(): string | null {
  if (location.host !== CARD_PAGE_HOST) {
    return null
  }

  const params = new URLSearchParams(location.hash.replace(/^#/, ""))
  return params.get(CARD_TEXT_PARAM)
}

function fillCardInput(text: string) {
  // 页面（React）渲染出输入框后再写入，最多等待 20 秒
  let remainingTries = 40

  const timer = window.setInterval(() => {
    const input = document.querySelector<HTMLTextAreaElement>(CARD_INPUT_SELECTOR)
    if (!input) {
      remainingTries -= 1
      if (remainingTries <= 0) {
        window.clearInterval(timer)
      }
      return
    }

    window.clearInterval(timer)
    // React 受控组件的值需要通过原生 setter 修改并派发 input 事件才能同步到组件状态
    const valueSetter = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value"
    )?.set
    valueSetter?.call(input, text)
    input.dispatchEvent(new Event("input", { bubbles: true }))

    // 清掉 hash，避免刷新时用旧内容覆盖页面里的新内容
    history.replaceState(null, "", `${location.pathname}${location.search}`)
  }, 500)
}

function fillCardText() {
  const text = readCardTextFromUrl()
  if (text) {
    fillCardInput(text)
  }
}

function renderNotes() {
  const currentRootElement = getRootContainer()

  if (rootElement !== currentRootElement) {
    rootElement = currentRootElement
    root = null
  }

  if (!root) {
    root = createRoot(currentRootElement)
  }

  ensureStyles()
  root.render(<Notes />)
}

function init() {
  if (shouldRedirectUrl()) {
    return
  }

  fillCardText()

  window.setTimeout(readTips, 100)

  document.body.addEventListener(
    "load",
    () => {
      readTips()
      restoreLinks()
    },
    false
  )

  window.setTimeout(() => {
    if (!canRenderCurrentDocument()) {
      return
    }
    renderNotes()
  }, 2000)
}

export function mountFeynmanNotes() {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true })
  } else {
    init()
  }
}

export default Notes
