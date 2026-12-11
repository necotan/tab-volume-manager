// pre-commit フックと Claude Code の Stop フックから実行する。
// ビルド工程がなく、誤りは Chrome で拡張機能を読み込んで初めて分かるため、読み込み前に検出できるものをここで検査する
import { execFileSync } from "node:child_process"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import vm from "node:vm"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const errors = []
const read = (file) => readFileSync(join(root, file), "utf8")

function checkSyntax() {
  const files = [
    ...readdirSync(root).filter((f) => f.endsWith(".js")),
    ...readdirSync(join(root, "scripts")).filter((f) => f.endsWith(".mjs")).map((f) => `scripts/${f}`),
  ]
  const hooksDir = join(root, ".claude", "hooks")
  if (existsSync(hooksDir)) {
    files.push(...readdirSync(hooksDir).filter((f) => f.endsWith(".mjs")).map((f) => `.claude/hooks/${f}`))
  }
  for (const file of files) {
    try {
      execFileSync(process.execPath, ["--check", join(root, file)], { stdio: "pipe" })
    } catch (e) {
      errors.push(`${file}: 構文エラー\n${String(e.stderr).trim()}`)
    }
  }
}

function checkManifest() {
  let manifest
  try {
    manifest = JSON.parse(read("manifest.json"))
  } catch (e) {
    errors.push(`manifest.json: JSON として読めません (${e.message})`)
    return
  }

  if (!/^\d+\.\d+\.\d+$/.test(manifest.version ?? "")) {
    errors.push(`manifest.json: version は x.y.z 形式にしてください (${manifest.version})`)
  }

  // ここに挙げたファイルが欠けていると、Chrome が拡張機能の読み込み自体を拒否する
  const referenced = [
    ...(manifest.content_scripts ?? []).flatMap((cs) => [...(cs.js ?? []), ...(cs.css ?? [])]),
    manifest.background?.service_worker,
    manifest.action?.default_popup,
    ...Object.values(manifest.icons ?? {}),
    ...Object.values(manifest.action?.default_icon ?? {}),
  ].filter(Boolean)
  for (const file of referenced) {
    if (!existsSync(join(root, file))) errors.push(`manifest.json: ${file} がありません`)
  }

  const popup = manifest.action?.default_popup
  if (popup && existsSync(join(root, popup))) {
    for (const [, src] of read(popup).matchAll(/<(?:script|link)[^>]+(?:src|href)="([^"]+)"/g)) {
      if (!/^[a-z]+:/i.test(src) && !existsSync(join(root, src))) errors.push(`${popup}: ${src} がありません`)
    }
  }
}

function checkI18n() {
  const context = {}
  try {
    // i18n.js は popup.html から通常のスクリプトとして読むので、const の宣言を取り出すため末尾で返す
    vm.runInNewContext(`${read("i18n.js")}\n;globalThis.result = i18nData;`, context)
  } catch (e) {
    errors.push(`i18n.js: 実行できません (${e.message})`)
    return
  }
  const { en, ja } = context.result ?? {}
  if (!en || !ja) {
    errors.push("i18n.js: en と ja の両方が必要です")
    return
  }

  for (const [lang, other, otherName] of [[en, ja, "ja"], [ja, en, "en"]]) {
    for (const key of Object.keys(lang)) {
      if (!(key in other)) errors.push(`i18n.js: ${key} が ${otherName} にありません`)
    }
  }
  for (const [name, dict] of [["en", en], ["ja", ja]]) {
    for (const [key, value] of Object.entries(dict)) {
      if (typeof value !== "string" || value.trim() === "") errors.push(`i18n.js: ${name}.${key} が空です`)
    }
  }

  for (const [, key] of read("popup.js").matchAll(/\bt\('([^']+)'\)/g)) {
    if (!(key in en)) errors.push(`popup.js: 未定義の翻訳キー ${key}`)
  }
}

function checkInnerHtml() {
  // タブのタイトルや URL はサイトが自由に決められるので、HTML として入れると popup に任意の要素を差し込まれる。
  // innerHTML は h() の html プロパティだけで使い、そこには固定の SVG 定数だけを渡す
  const lines = read("popup.js").split(/\r?\n/)
  lines.forEach((line, i) => {
    if (/^\s*(\/\/|\*|\/\*)/.test(line)) return
    if (/innerHTML|insertAdjacentHTML|outerHTML/.test(line) && !line.includes("node.innerHTML = value")) {
      errors.push(`popup.js:${i + 1}: innerHTML は h() の html プロパティ経由で使ってください`)
    }
    for (const [, value] of line.matchAll(/\bhtml:\s*([^,}\s]+)/g)) {
      if (!/^[A-Z_]+_SVG$/.test(value)) {
        errors.push(`popup.js:${i + 1}: html プロパティには *_SVG 定数だけを渡してください (${value})`)
      }
    }
  })
}

checkSyntax()
checkManifest()
checkI18n()
checkInnerHtml()

if (errors.length > 0) {
  console.error(errors.join("\n"))
  process.exit(1)
}
console.log("check: OK")
