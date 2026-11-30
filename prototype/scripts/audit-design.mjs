// 디자인 감사(작업 지시서 8장).
//  - 실패: UI 코드(src/app, src/components, src/styles)에서 tokens.css 밖의 하드코딩 색(hex, rgb/hsl, white/black 키워드)
//  - 경고: 사용자 화면 문자열에 남은 내부 용어(MOCK, OpenAI, NPC 등) — W1~W5 진행 중 줄여 갑니다
// 예외가 꼭 필요한 줄은 끝에 `design-audit-ignore` 주석을 답니다.
import { readdirSync, readFileSync } from "node:fs"
import { join, relative, sep } from "node:path"

const root = join(import.meta.dirname, "..")
const src = join(root, "src")
const tokenFile = join(src, "styles", "tokens.css")
const files = []
const walk = dir => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) walk(path)
    else if (/\.(css|tsx?)$/.test(entry.name)) files.push(path)
  }
}
walk(src)

const hex = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b/i
const fn = /\b(?:rgba?|hsla?)\(/i
const keyword = /:\s*[^;{}]*\b(?:white|black)\b/i
const uiFile = path => path.includes(sep + "components" + sep) || path.includes(sep + "app" + sep)
const internalTerms = /\b(?:MOCK|OpenAI|API|NPC)\b|텍스트 기반|비식별|원본 사진/

const colorHits = []
const termHits = []
for (const path of files) {
  const rel = relative(root, path).split(sep).join("/")
  const css = path.endsWith(".css")
  readFileSync(path, "utf8").split(/\r?\n/).forEach((line, index) => {
    if (line.includes("design-audit-ignore")) return
    const at = rel + ":" + (index + 1)
    if (path !== tokenFile && (uiFile(path) || path.includes(sep + "styles" + sep))) {
      const code = css ? line.replace(/\/\*.*?\*\//g, "") : line.replace(/\/\/.*$/, "")
      if (hex.test(code) || fn.test(code) || (css && keyword.test(code))) colorHits.push(at + "  " + line.trim())
    }
    if (!css && uiFile(path) && !rel.includes("/api/") && !rel.includes("admin")) {
      for (const match of line.matchAll(/(["'`>])([^"'`<>{}]*?)(?=["'`<])/g)) {
        if (internalTerms.test(match[2]) && /[가-힣]/.test(match[2])) { termHits.push(at + "  " + match[2].trim()); break }
      }
    }
  })
}

if (termHits.length) {
  console.warn("⚠ 사용자 화면 내부 용어 " + termHits.length + "건 (경고)")
  for (const hit of termHits) console.warn("  " + hit)
}
if (colorHits.length) {
  console.error("✖ tokens.css 밖 하드코딩 색 " + colorHits.length + "건")
  for (const hit of colorHits) console.error("  " + hit)
  process.exit(1)
}
console.log("✔ 하드코딩 색 0건 (" + files.length + "개 파일 검사)")
