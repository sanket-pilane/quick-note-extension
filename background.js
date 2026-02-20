chrome.runtime.onInstalled.addListener(() => {
    chrome.contextMenus.create({
        id: 'snag-to-quick-note',
        title: 'Send to Quick Note',
        contexts: ['selection']
    });
});

chrome.contextMenus.onClicked.addListener((incidentEvent) => {
    if (incidentEvent.menuItemId === 'snag-to-quick-note' && incidentEvent.selectionText) {
        chrome.storage.local.get(['storedArchives'], (knowledgeBase) => {
            const records = knowledgeBase.storedArchives || [];
            records.unshift({
                id: Date.now().toString(),
                content: incidentEvent.selectionText,
                timestamp: Date.now(),
                categoryColor: 'default'
            });
            chrome.storage.local.set({ storedArchives: records });
        });
    }
});
