# CLAUDE.md

## Language rules

- Respond to the user in Japanese.
- Commit messages: first line in English, all following lines in Japanese.
- Write code comments in Japanese.
- Use English for variable names, function names, file names, and translation keys.
- In `i18n.js`, write `ja` values in Japanese and `en` values in English.
- Release notes: English first, then Japanese.
- In docs, code comments, and commit messages, use ASCII instead of these symbols. This does not apply to UI text or release notes.
  - Arrows: `->` `<-` `=>` `<=>` (not `→` `←` `⇒` `⇔`)
  - Dashes and ellipsis: `-` (not `—` `–`), `...` (not `…`)
  - Math: `x` (not `×`), `~` (not `≒`), `>=` `<=` (not `≥` `≤`)
  - Quotes: `"` `'` (not `“ ”` `‘ ’`)
  - Lists and marks: `1.` `2.` (not `①` `②`), `OK` / `NG` or words (not `✓` `✗` or emoji)

## Project

Tab Volume Manager: a Chrome extension (Manifest V3, Chrome 111+) that boosts or lowers the volume of each tab up to 400% and saves it per page or per domain. Plain JavaScript with no build step and no npm dependencies; installed unpacked, not from the Chrome Web Store.

## Commands

- `node scripts/check.mjs`: syntax of every script, files referenced by `manifest.json` and `popup.html`, `en` / `ja` key match in `i18n.js`, translation keys used in `popup.js`, and the `innerHTML` rule below. Node.js is needed only for this check.
- There is no build, lint, or test suite.

## After every change

- Run `node scripts/check.mjs`. The git `pre-commit` hook and the Claude Code Stop hook run it too.
- Behavior can only be confirmed in Chrome: reload the extension in `chrome://extensions/`, then reload the test tabs (content scripts are not re-injected into open tabs).
- For changes to `inject.js` or `content.js`, test at least: a video site that uses MSE (YouTube), a page that plays sound through Web Audio (browser games, Genshin Impact web events), `<audio>` / `<video>` from another origin without CORS, and a video embedded in an iframe.
- For popup changes, check light and dark themes and both EN and JA.

## Layout

- `manifest.json`: two content script entries at `document_start` in all frames. `inject.js` runs in the page's MAIN world; `keys.js` + `content.js` run in the isolated world.
- `inject.js`: hooks `AudioNode.prototype.connect` / `disconnect` (inserts a GainNode and limiter before each realtime `destination`), `HTMLMediaElement.prototype.play`, and `AudioContext.prototype.createMediaElementSource`.
- `content.js`: applies the saved volume on load and relays popup messages to `inject.js`.
- `background.js`: returns the tab URL to content scripts in iframes, which cannot read the top page's URL.
- `keys.js`: storage key helpers shared by the popup and content scripts.
- `popup.html` / `popup.js` / `popup.css` / `i18n.js`: the popup.
- `scripts/check.mjs`: the check above.
- `.githooks/`: `pre-commit` (`scripts/check.mjs`) and `commit-msg` (line 1 format). Enable once per clone: `git config core.hooksPath .githooks`.
- `.claude/`: Claude Code settings (denied git commands) and the Stop hook that runs `scripts/check.mjs`. `settings.local.json` is personal and git-ignored.
- File names: camelCase.

## Rules

### Page scripts (`inject.js`)

- `inject.js` shares the page's globals and prototypes. A hook MUST NOT throw into page code or change what the original returns (e.g. `connect` returns its destination). Wrap extension logic in `try` / `catch` and fall back to the original behavior.
- MUST NOT touch `<audio>` / `<video>` while the volume is 100%. Connecting an element with `createMediaElementSource` is permanent, and the site's own later call on that element then fails.
- NEVER force `crossOrigin` or connect cross-origin media loaded without CORS: the request fails, or `MediaElementSource` outputs silence. Such media is only lowered through `element.volume`.
- Connect an element to the extension's AudioContext only after the context is `running`. Before that, the element stays silent.
- `content.js` and `inject.js` talk through the `tab-volume-manager:set` CustomEvent on `document`. Its `detail` crosses worlds, so pass primitives only. Do not use `window.postMessage`; the page's own `message` listeners receive it.

### Storage

- Keys: `vol_<origin>` is the domain default; `vol_<origin><pathname><search>` is the page setting and wins over the domain default. Values are `{ val, ts }` with `val` as a multiplier (`1.0` = 100%); older versions stored a bare number. `hiddenUrls` is the list of URLs hidden in the tab list.
- Users have saved data in these keys. Changing the key or value format needs code that still reads the old format (see `legacyFull` in `keys.js`).
- Build keys only with the helpers in `keys.js`. Keep its top-level code as `function` declarations: `chrome.scripting.executeScript` may inject it twice, and a second top-level `const` throws.

### Privacy and permissions

- NEVER add network requests, analytics, or remote code. The README promises that nothing leaves the browser.
- Ask first before adding a permission, `host_permissions`, or a `manifest.json` key that changes what the extension can access.

### Popup

- Tab titles, URLs, and favicon URLs come from websites. NEVER put them in `innerHTML`; build elements with `h()` and its `text` or attribute props. The `html` prop takes only the fixed `*_SVG` constants (`scripts/check.mjs` enforces both).
- All popup text goes through `t('<key>')`. Add every new key to both `en` and `ja` in `i18n.js` in the same change. Keys are camelCase (e.g. `hideTab`).

### Files and releases

- Files in the repository use CRLF line endings, except `.githooks/` (LF, set in `.gitattributes`). Keep CRLF when editing so diffs do not show every line.
- For a release, bump `version` in `manifest.json` (semver: new behavior -> minor, fixes only -> patch) and update `minimum_chrome_version` and the README requirements when a new API needs a newer Chrome.

## Comments

- Write only why: the reason for a choice, workarounds for browser quirks (autoplay policy, CORS, isolated worlds, etc.), and constraints the code alone does not show.
- Do not write what the code or names already say (e.g. "スライダー", "保存処理", "〜の処理"). If there is no why to explain, write no comment.
- No decorative characters such as `---`, `===`, `***`.
- Use `/** */` above a shared function (`keys.js`) when callers must know something to use it correctly: what the return value means, or rules they must follow. Use `//` for all other comments.

## Git workflow

- Do not run `git checkout -b`, `commit`, `push`, PR creation, `merge`, or `pull`. The user runs them.
- At the start of work, propose a branch name (`feature/xxx` or `fix/xxx`). Say no branch is needed only when the change touches nothing that ships: docs, README, CLAUDE.md, or code comments. Changes to UI text, CSS, `manifest.json`, scripts, or hooks need a branch.
- After code changes, run `git status` and `git diff` (plus `git diff --staged` if anything is staged), then propose a commit message based on the actual diff.

## Commit messages

| Prefix | Use |
|---|---|
| fix | Bug fix |
| hotfix | Critical bug fix |
| add | New file or feature |
| update | Feature change (not a bug) |
| change | Spec change |
| clean | Cleanup, refactoring |
| disable | Disable, comment out |
| remove | Remove a file or feature |
| upgrade | Version upgrade |
| revert | Revert a change |

- Line 1: `<prefix>: <summary in English>`.
- The body is optional. For a small change that line 1 fully describes, write line 1 only. Otherwise add a blank line and 1 to about 4 Japanese bullets; do not pad to reach 4.
- Bullets name the concrete files, functions, storage keys, or manifest keys changed and how. Do not explain causes or background unless the user asks.

```
upgrade: version to 1.1.0
```

```
fix: support Web Audio playback and stop breaking cross-origin media

- inject.js を MAIN world の content script に変更し、AudioNode.connect / disconnect をフックして Web Audio の出力に GainNode とリミッターを挿入
- crossOrigin の強制を廃止し、100% 以外のときだけメディア要素を接続、CORS なしの別オリジンは volume で縮小のみ対応
- background.js と keys.js を追加し、iframe でもトップページの保存設定を使用
```
