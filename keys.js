// popup と content script で共有する。executeScript で再注入されても再宣言エラーにならないよう、const ではなく function 宣言にしている

/**
 * 保存キーに使う URL の要素を返す。http(s) 以外や不正な URL は null。
 * legacyFull は旧バージョンが decodeURIComponent した URL で保存していたキーとの互換用。
 */
function getUrlKeys(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    const full = u.origin + u.pathname + u.search;
    let legacyFull = full;
    try {
      const decoded = new URL(decodeURIComponent(url));
      legacyFull = decoded.origin + decoded.pathname + decoded.search;
    } catch (e) {
      // 不正な % を含む URL は旧バージョンでは保存できていないので互換キーは不要
    }
    return { origin: u.origin, full, legacyFull };
  } catch (e) {
    return null;
  }
}

/** getUrlKeys の結果から、chrome.storage を引くキーを優先順に返す */
function storageKeysFor(keys) {
  return [`vol_${keys.full}`, `vol_${keys.legacyFull}`, `vol_${keys.origin}`];
}

/** 保存データから倍率を取り出す。旧形式の数値のみの保存値にも対応する */
function extractVolume(item) {
  if (typeof item === 'number') return item;
  if (item && typeof item.val === 'number') return item.val;
  return 1.0;
}

/** ページ個別の設定 > ドメインのデフォルト の順に倍率を返す。どちらもなければ null */
function resolveSavedVolume(items, keys) {
  for (const key of storageKeysFor(keys)) {
    if (items[key] !== undefined) return extractVolume(items[key]);
  }
  return null;
}
