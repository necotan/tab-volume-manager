<h1 align="center">Tab Volume Manager</h1>

<p align="center">
  English | <a href="README.ja.md">日本語</a>
</p>

<p align="center">
  <img src="icons/icon128.png" width="96" alt="Tab Volume Manager">
</p>

<p align="center">
  A Chrome extension that boosts or lowers the volume of each tab individually, up to 400%,<br>
  and remembers the volume for each page or site.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Chrome-111%2B-4285F4?logo=googlechrome&logoColor=white">
  <img src="https://img.shields.io/badge/Manifest-V3-4285F4">
  <img src="https://img.shields.io/badge/JavaScript-No%20build-F7DF1E?logo=javascript&logoColor=black">
  <br>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-green"></a>
</p>

## Features
- **Per-tab volume**: Set a different volume for each tab, from 0% to 400%
- **Boost**: Raise quiet videos and audio above 100%, with a limiter to reduce distortion
- **Auto save**: Remembers the volume for each page and restores it when you open the page again. You can also set a default volume for a whole domain
- **Web Audio support**: Works not only on `<audio>` / `<video>` but also on sound that games and similar sites play directly through the Web Audio API
- **iframes**: Applies the page's volume to embedded videos as well
- **Languages**: English / Japanese
- **Themes**: Light and dark

## Requirements
Google Chrome 111 or later

## Installation
This extension is not published on the Chrome Web Store. Install it manually:

1. Download the ZIP of the latest version from [Releases](https://github.com/NECOTAN/tab-volume-manager/releases) (or click **Code** -> **Download ZIP** at the top of this page).
2. Extract the ZIP file.
3. Open `chrome://extensions/` in Chrome.
4. Turn on **Developer mode** in the top right.
5. Click **Load unpacked** in the top left.
6. Select the extracted folder.

## Updating
1. Download and extract the new version, and replace the contents of your existing folder.
2. Open `chrome://extensions/` and click the reload button for Tab Volume Manager.
3. Reload any open tabs. A tab keeps using the old version until it is reloaded.

Your saved volume settings are kept.

## Usage
Click the extension icon to open the popup. It has three tabs.

| Tab | What it does |
| --- | --- |
| Current | Adjusts the volume of the current tab. The volume is saved for the page when you release the slider. **Reset** removes the page's setting and returns to the domain default (100% if none is set). |
| Tabs | Lists the tabs in the current window, with tabs playing sound first, and adjusts each one. Hide tabs you don't need with the x button. |
| Defaults | Sets a default volume for a domain (e.g. `example.com`). It applies to every page on that domain that has no page setting of its own. |

When both exist, the page setting takes priority over the domain default.

## Limitations
- Audio and video loaded from another domain without CORS can only be lowered (100% or below), not boosted. Web browsers do not allow an extension to process that sound.
- DRM-protected content and some custom players may not respond to volume changes.
- The extension cannot run on Chrome's own pages (`chrome://`) or the Chrome Web Store.

## Development
The extension is plain JavaScript with no build step. Edit the files, then click the reload button in `chrome://extensions/` and reload the tab you are testing.

### Prerequisites
- Google Chrome 111 or later
- Node.js (only for `scripts/check.mjs`)

### Checks
```bash
node scripts/check.mjs
```
Checks the syntax of every script, that the files referenced by `manifest.json` and `popup.html` exist, that the English and Japanese texts in `i18n.js` have the same keys, and that untrusted text is never inserted as HTML in the popup.

### Git Hooks (for committing changes)
If you plan to commit, enable the hooks in `.githooks/` once per clone:
```bash
git config core.hooksPath .githooks
```
`pre-commit` runs `scripts/check.mjs`, and `commit-msg` checks the format of the first line.

## Project Structure

```text
/
├── manifest.json      # Manifest V3. Content scripts run at document_start in all frames
├── inject.js          # Runs in the page (MAIN world). Hooks Web Audio and media playback to apply the gain
├── content.js         # Applies the saved volume on load and relays popup messages to inject.js
├── background.js      # Returns the tab URL to content scripts inside iframes
├── keys.js            # Storage key helpers shared by the popup and content scripts
├── popup.html         # Popup
├── popup.js
├── popup.css
├── i18n.js            # English and Japanese texts
├── icons/
├── scripts/
│   └── check.mjs      # Pre-load checks (run by the pre-commit hook)
└── .githooks/         # pre-commit, commit-msg
```

## Credits
- Extension icon: [Ikonate](https://ikonate.com/) (Licensed under MIT)
- UI icons: [Feather](https://feathericons.com/) (Licensed under MIT)

## Disclaimer

**1. Effects on Hardware and Hearing**
This extension can amplify audio beyond the normal maximum volume (up to 400%).
Excessive volume can cause **irreversible physical damage to audio equipment such as speakers and headphones**. Listening at high volume or for long periods can also **harm your hearing**.
Always start from a low level, raise the volume gradually, and adjust it carefully at your own risk.

**2. Data Handling and Privacy**
This software is designed to run only inside your browser.
It uses the browser's storage (`chrome.storage`) to save the volume for each page and site, but **it never sends or collects your browsing history, input, settings, or any other data to or from external servers.**

**3. Scope of Operation**
This extension is intended to work on websites that use HTML5 `<audio>` / `<video>` tags or the Web Audio API.
Audio and video from other domains that do not support CORS cannot be boosted and can only be lowered to 100% or below. Volume control may also not work correctly on content protected by DRM (copy protection technology). Operation on every website is not guaranteed.

**4. Disclaimer and Limitation of Liability**
This software is a personal project provided "as is".
The developer accepts no liability for any damages (including hardware failure, data loss, interruption of work, or emotional distress) arising from installing or using this extension, or from being unable to use it.

**5. Changes in the External Environment**
Updates to Google Chrome or changes to websites may make features unavailable without notice. The developer has no obligation to provide fixes or updates for such changes.

## License
The source code of this project is released under the [MIT License](LICENSE). You may use it freely, commercially or non-commercially, within the terms of the license.
