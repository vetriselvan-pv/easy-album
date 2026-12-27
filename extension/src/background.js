// Background service worker for Easy Album Chrome Extension (MV3)
chrome.runtime.onInstalled.addListener(() => {
  console.log('Easy Album Extension Installed');
});

// Open Easy Album in a full browser tab (or focus it if already open)
// so the sidebar workspace, tables, drawers, and galleries have full room.
chrome.action.onClicked.addListener(async () => {
  const appUrl = chrome.runtime.getURL('index.html');
  const existingTabs = await chrome.tabs.query({ url: `${appUrl}*` });
  if (existingTabs.length > 0 && existingTabs[0].id !== undefined) {
    const tab = existingTabs[0];
    await chrome.tabs.update(tab.id, { active: true });
    if (tab.windowId !== undefined) {
      await chrome.windows.update(tab.windowId, { focused: true });
    }
    return;
  }
  await chrome.tabs.create({ url: `${appUrl}#/login` });
});

// Focus Easy Album tab when a native Chrome notification is clicked
chrome.notifications.onClicked.addListener(async () => {
  const appUrl = chrome.runtime.getURL('index.html');
  const existingTabs = await chrome.tabs.query({ url: `${appUrl}*` });
  if (existingTabs.length > 0 && existingTabs[0].id !== undefined) {
    const tab = existingTabs[0];
    await chrome.tabs.update(tab.id, { active: true });
    if (tab.windowId !== undefined) {
      await chrome.windows.update(tab.windowId, { focused: true });
    }
    return;
  }
  await chrome.tabs.create({ url: appUrl });
});

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === 'GET_AUTH_TOKEN') {
    chrome.storage.session.get(['jwtToken'], (result) => {
      sendResponse({ token: result?.jwtToken ?? null });
    });
    return true;
  }
  return false;
});
