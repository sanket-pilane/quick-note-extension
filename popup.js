const activeDraftBuffer = document.getElementById('note-input');
const charCount = document.getElementById('char-count');
const themeToggle = document.getElementById('theme-toggle');
const copyBtn = document.getElementById('copy-btn');
const exportBtn = document.getElementById('export-btn');
const pasteBtn = document.getElementById('paste-btn');

const tabNew = document.getElementById('tab-new');
const tabHistory = document.getElementById('tab-history');
const viewCreate = document.getElementById('view-create');
const viewHistory = document.getElementById('view-history');
const historyListContainer = document.getElementById('history-list');

let writeDelayTimer;
let currentBufferId = null;

chrome.storage.local.get(['theme'], (result) => {
  if (result.theme === 'dark') {
    document.documentElement.setAttribute('data-theme', 'dark');
  }
});

function applyBufferMetrics() {
  activeDraftBuffer.focus();
  const currentLength = activeDraftBuffer.value.length;
  charCount.textContent = `${currentLength} chars`;
}

chrome.storage.local.get(['storedArchives', 'lastActiveId'], (payload) => {
  const archives = payload.storedArchives || [];
  if (payload.lastActiveId) {
    const freshDraft = archives.find(a => a.id === payload.lastActiveId);
    if (freshDraft) {
      activeDraftBuffer.value = freshDraft.content;
      currentBufferId = freshDraft.id;
    }
  }
  applyBufferMetrics();
});

function handleDataPersistence() {
  const presentText = activeDraftBuffer.value;
  chrome.storage.local.get(['storedArchives'], (dataWrapper) => {
    let archivesCollection = dataWrapper.storedArchives || [];

    if (!currentBufferId && presentText.trim().length > 0) {
      currentBufferId = Date.now().toString();
      archivesCollection.unshift({
        id: currentBufferId,
        content: presentText,
        timestamp: Date.now()
      });
    } else if (currentBufferId) {
      const idx = archivesCollection.findIndex(item => item.id === currentBufferId);
      if (idx !== -1) {
        if (presentText.trim().length === 0) {
          archivesCollection.splice(idx, 1);
          currentBufferId = null;
        } else {
          archivesCollection[idx].content = presentText;
          archivesCollection[idx].timestamp = Date.now();
          const movingItem = archivesCollection.splice(idx, 1)[0];
          archivesCollection.unshift(movingItem);
        }
      }
    }
    chrome.storage.local.set({ storedArchives: archivesCollection, lastActiveId: currentBufferId });
  });
}

function renderHistoryList() {
  chrome.storage.local.get(['storedArchives'], (layerWrapper) => {
    const historicalEntries = layerWrapper.storedArchives || [];
    historyListContainer.innerHTML = '';

    if (historicalEntries.length === 0) {
      const emptyIndicator = document.createElement('div');
      emptyIndicator.textContent = 'No archives found.';
      emptyIndicator.style.opacity = '0.5';
      emptyIndicator.style.fontSize = '13px';
      historyListContainer.appendChild(emptyIndicator);
      return;
    }

    historicalEntries.forEach(record => {
      const nodeBlock = document.createElement('div');
      nodeBlock.className = 'history-item';

      const briefNode = document.createElement('div');
      briefNode.className = 'history-item-preview';
      briefNode.textContent = record.content.replace(/\n/g, ' ').substring(0, 50) || 'Empty string';

      const timeNode = document.createElement('div');
      timeNode.className = 'history-item-time';
      const parsedMoment = new Date(record.timestamp);
      timeNode.textContent = `${parsedMoment.toLocaleDateString()} ${parsedMoment.toLocaleTimeString()}`;

      nodeBlock.appendChild(briefNode);
      nodeBlock.appendChild(timeNode);

      nodeBlock.addEventListener('click', () => {
        currentBufferId = record.id;
        activeDraftBuffer.value = record.content;
        applyBufferMetrics();
        tabNew.click();
      });

      historyListContainer.appendChild(nodeBlock);
    });
  });
}

activeDraftBuffer.addEventListener('input', () => {
  clearTimeout(writeDelayTimer);
  applyBufferMetrics();
  writeDelayTimer = setTimeout(handleDataPersistence, 500);
});

tabNew.addEventListener('click', () => {
  tabNew.classList.add('active');
  tabHistory.classList.remove('active');
  viewCreate.classList.add('active-view');
  viewHistory.classList.remove('active-view');
  applyBufferMetrics();
});

tabHistory.addEventListener('click', () => {
  tabHistory.classList.add('active');
  tabNew.classList.remove('active');
  viewHistory.classList.add('active-view');
  viewCreate.classList.remove('active-view');
  currentBufferId = null;
  activeDraftBuffer.value = '';
  applyBufferMetrics();
  renderHistoryList();
});

themeToggle.addEventListener('click', () => {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  if (isDark) {
    document.documentElement.removeAttribute('data-theme');
    chrome.storage.local.set({ theme: 'light' });
  } else {
    document.documentElement.setAttribute('data-theme', 'dark');
    chrome.storage.local.set({ theme: 'dark' });
  }
});

async function clipboardSnatcher() {
  try {
    const grabbedMaterial = await navigator.clipboard.readText();
    if (grabbedMaterial) {
      activeDraftBuffer.value += grabbedMaterial;
      applyBufferMetrics();
      handleDataPersistence();
    }
  } catch (err) { }
}

pasteBtn.addEventListener('click', clipboardSnatcher);

copyBtn.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(activeDraftBuffer.value);
    const originalText = copyBtn.textContent;
    copyBtn.textContent = 'Copied!';
    setTimeout(() => {
      copyBtn.textContent = originalText;
    }, 1500);
  } catch (err) { }
});

exportBtn.addEventListener('click', () => {
  const blob = new Blob([activeDraftBuffer.value], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  chrome.downloads.download({
    url: url,
    filename: 'note.txt',
    saveAs: true
  });
});