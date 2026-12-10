(() => {
  // executeScript で再注入されたときにリスナーを二重登録しないため。isolated world なのでページからは見えない
  if (window.__tabVolumeManagerContent) return;
  window.__tabVolumeManagerContent = true;

  // inject.js と同じ名前にすること
  const SET_EVENT = 'tab-volume-manager:set';

  let currentValue = 1.0;
  let receivedCommand = false;

  function applyVolume(value) {
    currentValue = value;
    // postMessage だとページ側の message リスナーにも届いてしまうため CustomEvent を使う。
    // detail はワールドをまたぐのでプリミティブしか渡せない
    document.dispatchEvent(new CustomEvent(SET_EVENT, { detail: value }));
  }

  chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
    if (request.action === 'setVolume') {
      receivedCommand = true;
      applyVolume(request.value);
      // 応答しないと popup 側の sendMessage が失敗扱いになり、不要な再注入が走る
      sendResponse({ ok: true });
    } else if (request.action === 'getVolume') {
      sendResponse({ value: currentValue });
    }
  });

  async function getTopUrl() {
    if (window === window.top) return location.href;
    try {
      const response = await chrome.runtime.sendMessage({ action: 'getTabUrl' });
      return response?.url ?? null;
    } catch (e) {
      return null;
    }
  }

  async function applySavedVolume() {
    // iframe でもトップページの設定を使う。iframe 自身の URL だと埋め込み動画などに設定が効かない
    const keys = getUrlKeys(await getTopUrl());
    if (!keys) return;
    const items = await chrome.storage.local.get(storageKeysFor(keys));
    const saved = resolveSavedVolume(items, keys);
    // 読み込み中にポップアップから操作された場合はそちらを優先する
    if (saved !== null && !receivedCommand) applyVolume(saved);
  }

  applySavedVolume();
})();
