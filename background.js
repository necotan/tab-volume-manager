// iframe 内の content script はトップページの URL を読めないため、保存キーを決めるのにタブの URL を返す
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'getTabUrl') {
    sendResponse({ url: sender.tab?.url ?? null });
  }
});
