document.addEventListener('DOMContentLoaded', () => {
  // 慣性スクロール
  class MomentumScroller {
    constructor(element) {
      this.el = element;
      this.currentY = 0;
      this.targetY = 0;
      this.ease = 0.08;
      this.isScrolling = false;
      this.rafId = null;

      this.onWheel = this.onWheel.bind(this);
      this.update = this.update.bind(this);

      this.el.addEventListener('wheel', this.onWheel, { passive: false });
    }

    onWheel(e) {
      e.preventDefault();

      if (!this.isScrolling) {
        this.currentY = this.el.scrollTop;
        this.targetY = this.el.scrollTop;
      }

      this.targetY += e.deltaY;

      const maxScroll = this.el.scrollHeight - this.el.clientHeight;
      this.targetY = Math.max(0, Math.min(this.targetY, maxScroll));

      if (!this.isScrolling) {
        this.isScrolling = true;
        this.rafId = requestAnimationFrame(this.update);
      }
    }

    update() {
      if (!this.isScrolling) return;

      const diff = this.targetY - this.currentY;
      this.currentY += diff * this.ease;

      this.el.scrollTop = this.currentY;

      if (Math.abs(diff) < 0.5) {
        this.currentY = this.targetY;
        this.el.scrollTop = this.targetY;
        this.isScrolling = false;
        cancelAnimationFrame(this.rafId);
      } else {
        this.rafId = requestAnimationFrame(this.update);
      }
    }

    refresh() {
      this.currentY = this.el.scrollTop;
      this.targetY = this.el.scrollTop;
      this.isScrolling = false;
      if (this.rafId) cancelAnimationFrame(this.rafId);
    }
  }

  const els = {
    slider: document.getElementById('volume-slider'),
    display: document.getElementById('volume-value'),
    themeToggle: document.getElementById('theme-toggle'),
    langToggle: document.getElementById('lang-toggle'),
    langText: document.getElementById('lang-text'),
    titleText: document.getElementById('title-text'),
    resetBtn: document.getElementById('reset-btn'),
    labelLevel: document.getElementById('label-level'),
    navCurrent: document.getElementById('nav-current'),
    navList: document.getElementById('nav-list'),
    navDomains: document.getElementById('nav-domains'),
    secCurrent: document.getElementById('section-current'),
    secList: document.getElementById('section-list'),
    secDomains: document.getElementById('section-domains'),
    listContainer: document.getElementById('audio-list-container'),
    domainListContainer: document.getElementById('domain-list-container'),
    domainInput: document.getElementById('domain-input'),
    addDomainBtn: document.getElementById('add-domain-btn'),
    version: document.getElementById('app-version')
  };

  els.version.textContent = chrome.runtime.getManifest().version;

  const listScroller = new MomentumScroller(els.listContainer);
  const domainScroller = new MomentumScroller(els.domainListContainer);

  // chrome.storage.local の容量上限に近づかないよう、古い設定から削除する
  const MAX_SAVED_ITEMS = 500;
  const DEFAULT_PERCENT = 100;
  let isAccordionOpen = false;
  let currentTab = null;
  // 言語切り替えなどで描画が重なったとき、古い描画結果を捨てるための連番
  let audioListRenderSeq = 0;
  let domainListRenderSeq = 0;
  const scrollObservers = new WeakMap();

  const GLOBE_ICON_SVG = `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>`;
  const CHEVRON_ICON_SVG = `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>`;
  const RESET_ICON_SVG = `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M23 4v6h-6"></path><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path></svg>`;
  const CLOSE_ICON_SVG = `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`;

  let currentLang = localStorage.getItem('lang') === 'ja' ? 'ja' : 'en';
  const t = (key) => i18nData[currentLang][key];

  // タブのタイトルや favicon の URL はサイトが自由に決められるので、innerHTML に入れず属性やテキストとして設定する。
  // html は上の固定 SVG 定数を入れるときだけ使う
  function h(tag, props = {}, children = []) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (key === 'class') node.className = value;
      else if (key === 'text') node.textContent = value;
      else if (key === 'html') node.innerHTML = value;
      else if (key === 'style') node.style.cssText = value;
      else node.setAttribute(key, value);
    }
    children.forEach((child) => child && node.appendChild(child));
    return node;
  }

  function createFavicon(url) {
    return url ? h('img', { src: url }) : h('div', { class: 'default-icon', html: GLOBE_ICON_SVG });
  }

  function createSmallFavicon(url) {
    return url
      ? h('img', { src: url, style: 'width:16px;height:16px;object-fit:contain;border-radius:2px;' })
      : h('div', {
          style: 'width:16px;height:16px;color:var(--text-secondary);display:flex;align-items:center;justify-content:center;',
          html: GLOBE_ICON_SVG
        });
  }

  function showEmpty(container, message) {
    container.replaceChildren(h('div', { class: 'empty-state' }, [h('p', { class: 'empty-msg', text: message })]));
  }

  function createSliderRow(className, percent) {
    const slider = h('input', { type: 'range', class: className, min: '0', max: '400', value: String(percent) });
    const valDisplay = h('span', { class: 'tab-val', text: `${percent}%` });
    return { row: h('div', { class: 'tab-slider-row' }, [slider, valDisplay]), slider, valDisplay };
  }

  // スクロールで表示されたリスト項目を順にフェードインさせる
  function attachScrollObserver(container) {
    scrollObservers.get(container)?.disconnect();
    const observer = new IntersectionObserver((entries, obs) => {
      entries.forEach((entry, index) => {
        if (entry.isIntersecting) {
          setTimeout(() => entry.target.classList.add('is-visible'), index * 40);
          obs.unobserve(entry.target);
        }
      });
    }, { root: container, threshold: 0.1 });
    scrollObservers.set(container, observer);
    container.querySelectorAll('.scroll-anim-item:not(.is-visible)').forEach((item) => observer.observe(item));
  }

  function updateLangUI() {
    els.langText.textContent = currentLang.toUpperCase();
    els.titleText.textContent = t('title');
    els.resetBtn.textContent = t('reset');
    els.navCurrent.textContent = t('tabCurrent');
    els.navList.textContent = t('tabList');
    els.navDomains.textContent = t('tabDomains');
    els.domainInput.placeholder = t('placeholder');
    els.labelLevel.textContent = t('level');
    localStorage.setItem('lang', currentLang);
  }

  els.langToggle.addEventListener('click', () => {
    currentLang = currentLang === 'en' ? 'ja' : 'en';
    updateLangUI();
    if (!els.secList.classList.contains('hidden')) renderAudioList();
    if (!els.secDomains.classList.contains('hidden')) renderDomainList();
  });

  if (localStorage.getItem('theme') === 'dark') document.documentElement.classList.add('dark-mode');

  els.themeToggle.addEventListener('click', () => {
    document.documentElement.classList.toggle('dark-mode');
    localStorage.setItem('theme', document.documentElement.classList.contains('dark-mode') ? 'dark' : 'light');
  });

  function switchTab(target) {
    [els.navCurrent, els.navList, els.navDomains].forEach((btn) => btn.classList.remove('active'));
    [els.secCurrent, els.secList, els.secDomains].forEach((sec) => sec.classList.add('hidden'));

    if (target === 'current') {
      els.navCurrent.classList.add('active');
      els.secCurrent.classList.remove('hidden');
    } else if (target === 'list') {
      els.navList.classList.add('active');
      els.secList.classList.remove('hidden');
      listScroller.refresh();
      renderAudioList();
    } else if (target === 'domains') {
      els.navDomains.classList.add('active');
      els.secDomains.classList.remove('hidden');
      domainScroller.refresh();
      renderDomainList();
    }
  }

  els.navCurrent.addEventListener('click', () => switchTab('current'));
  els.navList.addEventListener('click', () => switchTab('list'));
  els.navDomains.addEventListener('click', () => switchTab('domains'));

  function updateSliderUI(percent) {
    els.slider.value = percent;
    els.display.textContent = percent;
  }

  function isCurrentTab(tab) {
    return currentTab !== null && tab.id === currentTab.id;
  }

  function timestampOf(item) {
    return (item && typeof item === 'object' && item.ts) || 0;
  }

  async function saveVolume(keySuffix, percent) {
    const key = `vol_${keySuffix}`;
    const items = await chrome.storage.local.get(null);

    if (items[key] === undefined) {
      const volumeKeys = Object.keys(items).filter((k) => k.startsWith('vol_'));
      if (volumeKeys.length >= MAX_SAVED_ITEMS) {
        const oldestKey = volumeKeys.reduce((a, b) => (timestampOf(items[a]) <= timestampOf(items[b]) ? a : b));
        await chrome.storage.local.remove(oldestKey);
      }
    }

    await chrome.storage.local.set({ [key]: { val: percent / 100, ts: Date.now() } });
  }

  async function savePageVolume(url, percent) {
    const keys = getUrlKeys(url);
    if (!keys) return;
    await saveVolume(keys.full, percent);
    // 旧形式のキーが残っていると、削除やリセットの後にそちらが効いてしまう
    if (keys.legacyFull !== keys.full) await chrome.storage.local.remove(`vol_${keys.legacyFull}`);
  }

  function toPercent(multiplier) {
    return Math.round(multiplier * 100);
  }

  async function getSavedPercent(url) {
    const keys = getUrlKeys(url);
    if (!keys) return null;
    const saved = resolveSavedVolume(await chrome.storage.local.get(storageKeysFor(keys)), keys);
    return saved === null ? null : toPercent(saved);
  }

  // ページ個別の設定を消して、ドメインのデフォルト(なければ 100%)に戻す
  async function resetPageVolume(tab) {
    const keys = getUrlKeys(tab.url);
    let percent = DEFAULT_PERCENT;
    if (keys) {
      await chrome.storage.local.remove([`vol_${keys.full}`, `vol_${keys.legacyFull}`]);
      const saved = await getSavedPercent(tab.url);
      if (saved !== null) percent = saved;
    }
    await sendVolumeCommand(tab, percent);
    return percent;
  }

  async function getHiddenUrls() {
    const result = await chrome.storage.local.get('hiddenUrls');
    return result.hiddenUrls || [];
  }

  async function setUrlHidden(url, hidden) {
    const list = (await getHiddenUrls()).filter((u) => u !== url);
    if (hidden) list.push(url);
    await chrome.storage.local.set({ hiddenUrls: list });
  }

  // 拡張機能の導入前から開いていたタブには content script が入っていないので、ここで注入する
  async function injectContentScripts(tabId) {
    const target = { tabId, allFrames: true };
    await chrome.scripting.executeScript({ target, files: ['inject.js'], world: 'MAIN' });
    await chrome.scripting.executeScript({ target, files: ['keys.js', 'content.js'] });
  }

  async function sendVolumeCommand(tab, percent) {
    const message = { action: 'setVolume', value: percent / 100 };
    try {
      await chrome.tabs.sendMessage(tab.id, message);
    } catch (e) {
      try {
        await injectContentScripts(tab.id);
        await chrome.tabs.sendMessage(tab.id, message);
      } catch (e2) {
        // chrome:// やウェブストアなど、拡張機能がスクリプトを入れられないページ
      }
    }
  }

  function getTabVolume(tabId) {
    return new Promise((resolve) => {
      // 応答しないタブ(破棄済みなど)で一覧の表示が止まらないようにする
      const timeoutId = setTimeout(() => resolve(null), 500);
      chrome.tabs.sendMessage(tabId, { action: 'getVolume' }, (response) => {
        clearTimeout(timeoutId);
        if (!chrome.runtime.lastError && response && typeof response.value === 'number') {
          resolve(toPercent(response.value));
        } else {
          resolve(null);
        }
      });
    });
  }

  async function init() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) return;
    currentTab = tab;

    const realPercent = await getTabVolume(tab.id);
    if (realPercent !== null) {
      updateSliderUI(realPercent);
      return;
    }

    const percent = (await getSavedPercent(tab.url)) ?? DEFAULT_PERCENT;
    updateSliderUI(percent);
    if (percent !== DEFAULT_PERCENT) sendVolumeCommand(tab, percent);
  }

  els.slider.addEventListener('input', (e) => {
    const percent = Number(e.target.value);
    els.display.textContent = percent;
    if (currentTab) sendVolumeCommand(currentTab, percent);
  });

  els.slider.addEventListener('change', (e) => {
    if (currentTab) savePageVolume(currentTab.url, Number(e.target.value));
  });

  els.resetBtn.addEventListener('click', async () => {
    if (!currentTab) return;
    updateSliderUI(await resetPageVolume(currentTab));
  });

  function createTabItem(tab, percent) {
    const isCurrent = isCurrentTab(tab);
    const titleStyle = (isCurrent || tab.audible) ? 'font-weight:600; color:var(--text-primary);' : 'color:var(--text-secondary);';
    const title = h('div', { class: 'tab-title', title: tab.title, style: titleStyle, text: tab.title });
    if (isCurrent) title.appendChild(h('span', { style: 'font-size:10px; opacity:0.6; margin-left:4px;', text: t('currentTag') }));
    if (tab.audible) title.appendChild(h('span', { style: 'margin-left:auto;', text: '🔊' }));

    const resetBtn = h('button', { class: 'reset-tab-btn', title: t('reset'), html: RESET_ICON_SVG });
    const hideBtn = h('button', { class: 'hide-tab-btn', title: t('hideTab'), html: CLOSE_ICON_SVG });
    const { row, slider, valDisplay } = createSliderRow('tab-slider', percent);

    const item = h('div', { class: 'tab-item scroll-anim-item' }, [
      h('div', { class: 'tab-header' }, [
        h('div', { class: 'tab-icon' }, [createFavicon(tab.favIconUrl)]),
        title,
        h('div', { class: 'tab-actions' }, [resetBtn, hideBtn])
      ]),
      row
    ]);

    function showPercent(value) {
      slider.value = value;
      valDisplay.textContent = `${value}%`;
      if (isCurrent) updateSliderUI(value);
    }

    slider.addEventListener('input', (e) => {
      const value = Number(e.target.value);
      showPercent(value);
      sendVolumeCommand(tab, value);
    });

    slider.addEventListener('change', (e) => {
      savePageVolume(tab.url, Number(e.target.value));
    });

    resetBtn.addEventListener('click', async () => {
      showPercent(await resetPageVolume(tab));
    });

    hideBtn.addEventListener('click', async () => {
      await setUrlHidden(tab.url, true);
      renderAudioList();
    });

    return item;
  }

  function createHiddenAccordion(hiddenTabs) {
    const header = h('button', { class: `accordion-header ${isAccordionOpen ? 'active' : ''}` }, [
      h('span', { text: `${t('hiddenTitle')} (${hiddenTabs.length})` }),
      h('span', { class: 'accordion-icon', html: CHEVRON_ICON_SVG })
    ]);

    const content = h('div', { class: `accordion-content ${isAccordionOpen ? 'open' : ''}` });
    if (isAccordionOpen) {
      content.style.height = 'auto';
      content.style.opacity = '1';
      content.style.marginTop = '8px';
    }

    hiddenTabs.forEach(({ tab }) => {
      const restoreBtn = h('button', { class: 'restore-btn', title: t('restoreTab'), text: '＋' });
      restoreBtn.addEventListener('click', async () => {
        await setUrlHidden(tab.url, false);
        renderAudioList();
      });
      content.appendChild(h('div', { class: 'hidden-tab-item scroll-anim-item' }, [
        h('div', { style: 'display:flex;align-items:center;gap:8px;overflow:hidden;' }, [
          createSmallFavicon(tab.favIconUrl),
          h('span', { style: 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;', text: tab.title })
        ]),
        restoreBtn
      ]));
    });

    // height: auto はアニメーションできないので、実際の高さとの間で切り替える
    header.addEventListener('click', () => {
      isAccordionOpen = !isAccordionOpen;
      header.classList.toggle('active');

      if (isAccordionOpen) {
        content.classList.add('open');
        const height = content.scrollHeight;
        content.style.height = '0px';
        requestAnimationFrame(() => {
          content.style.height = `${height}px`;
          content.style.opacity = '1';
          content.style.marginTop = '8px';
        });
        content.addEventListener('transitionend', () => {
          if (isAccordionOpen) content.style.height = 'auto';
        }, { once: true });
      } else {
        content.style.height = `${content.scrollHeight}px`;
        content.style.opacity = '1';
        content.style.marginTop = '8px';
        // 上の高さを確定させてから 0 に変えないと、トランジションが起きない
        content.offsetHeight;
        requestAnimationFrame(() => {
          content.classList.remove('open');
          content.style.height = '0px';
          content.style.opacity = '0';
          content.style.marginTop = '0';
        });
      }
    });

    return h('div', { class: 'accordion-container' }, [header, content]);
  }

  async function renderAudioList() {
    const seq = ++audioListRenderSeq;
    const allTabs = await chrome.tabs.query({ currentWindow: true });
    const validTabs = allTabs.filter((tab) => tab.url && !tab.url.startsWith('chrome://'));

    const [storageData, hiddenUrls, realPercents] = await Promise.all([
      chrome.storage.local.get(null),
      getHiddenUrls(),
      Promise.all(validTabs.map((tab) => getTabVolume(tab.id)))
    ]);
    if (seq !== audioListRenderSeq) return;

    if (validTabs.length === 0) {
      showEmpty(els.listContainer, t('empty'));
      return;
    }

    const tabsWithVol = validTabs.map((tab, i) => {
      let percent = realPercents[i];
      if (percent === null) {
        const keys = getUrlKeys(tab.url);
        const saved = keys ? resolveSavedVolume(storageData, keys) : null;
        percent = saved === null ? DEFAULT_PERCENT : toPercent(saved);
      }
      return { tab, percent };
    });

    // 音が出ている > 現在のタブ > タブの並び順
    tabsWithVol.sort((a, b) =>
      (b.tab.audible - a.tab.audible) || (b.tab.active - a.tab.active) || (a.tab.index - b.tab.index)
    );

    const visibleTabs = tabsWithVol.filter(({ tab }) => !hiddenUrls.includes(tab.url));
    const hiddenTabs = tabsWithVol.filter(({ tab }) => hiddenUrls.includes(tab.url));

    els.listContainer.replaceChildren(...visibleTabs.map(({ tab, percent }) => createTabItem(tab, percent)));
    if (hiddenTabs.length > 0) els.listContainer.appendChild(createHiddenAccordion(hiddenTabs));

    requestAnimationFrame(() => attachScrollObserver(els.listContainer));
  }

  function isOriginKey(urlStr) {
    const keys = getUrlKeys(urlStr);
    return keys !== null && keys.origin === urlStr;
  }

  // ドメインのデフォルト設定の変更を、そのドメインで開いているタブに反映する
  async function syncTabsWithDomain(origin, percent) {
    const [tabs, items] = await Promise.all([chrome.tabs.query({}), chrome.storage.local.get(null)]);
    for (const tab of tabs) {
      const keys = getUrlKeys(tab.url);
      if (!keys || keys.origin !== origin) continue;
      // ページ個別の設定があるタブはそちらが優先される
      if (items[`vol_${keys.full}`] !== undefined || items[`vol_${keys.legacyFull}`] !== undefined) continue;
      sendVolumeCommand(tab, percent);
      if (isCurrentTab(tab)) updateSliderUI(percent);
    }
  }

  function createDomainItem(origin, percent) {
    const deleteBtn = h('button', { class: 'delete-btn', title: t('removeDomain'), html: CLOSE_ICON_SVG });
    const { row, slider, valDisplay } = createSliderRow('domain-slider', percent);

    slider.addEventListener('input', (e) => {
      valDisplay.textContent = `${e.target.value}%`;
    });

    slider.addEventListener('change', async (e) => {
      const value = Number(e.target.value);
      await saveVolume(origin, value);
      syncTabsWithDomain(origin, value);
    });

    deleteBtn.addEventListener('click', async () => {
      await chrome.storage.local.remove(`vol_${origin}`);
      await syncTabsWithDomain(origin, DEFAULT_PERCENT);
      renderDomainList();
    });

    return h('div', { class: 'domain-item scroll-anim-item' }, [
      h('div', { class: 'domain-header' }, [
        h('span', { class: 'domain-title', title: origin, text: new URL(origin).hostname }),
        deleteBtn
      ]),
      row
    ]);
  }

  async function renderDomainList() {
    const seq = ++domainListRenderSeq;
    const items = await chrome.storage.local.get(null);
    if (seq !== domainListRenderSeq) return;

    const origins = Object.keys(items)
      .filter((key) => key.startsWith('vol_'))
      .map((key) => key.slice('vol_'.length))
      .filter(isOriginKey)
      .sort();

    if (origins.length === 0) {
      showEmpty(els.domainListContainer, t('emptyDomains'));
      return;
    }

    els.domainListContainer.replaceChildren(
      ...origins.map((origin) => createDomainItem(origin, toPercent(extractVolume(items[`vol_${origin}`]))))
    );
    requestAnimationFrame(() => attachScrollObserver(els.domainListContainer));
  }

  els.addDomainBtn.addEventListener('click', async () => {
    const input = els.domainInput.value.trim();
    if (!input) return;
    const keys = getUrlKeys(/^https?:\/\//i.test(input) ? input : `https://${input}`);
    if (!keys) {
      alert(t('invalidDomain'));
      return;
    }
    const key = `vol_${keys.origin}`;
    // 既存の設定を 100% で上書きしない
    if ((await chrome.storage.local.get(key))[key] === undefined) {
      await saveVolume(keys.origin, DEFAULT_PERCENT);
    }
    els.domainInput.value = '';
    renderDomainList();
  });

  updateLangUI();
  init();
});
