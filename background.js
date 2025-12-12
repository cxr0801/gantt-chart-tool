// Background service worker for Gantt Chart Extension

// 安裝時初始化數據
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(['projects'], (result) => {
    if (!result.projects) {
      // 創建默認項目
      const defaultProject = {
        id: 'project-' + Date.now(),
        name: '我的第一個項目',
        color: '#667EEA',
        createdAt: new Date().toISOString(),
        tasks: []
      };

      chrome.storage.local.set({
        projects: [defaultProject],
        currentProjectId: defaultProject.id
      });
    }
  });
});

// 保持 service worker 活躍
self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});
