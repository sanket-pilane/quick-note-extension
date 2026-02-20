const activeDraftBuffer = document.getElementById('note-input');
const contentMetrics = document.getElementById('content-metrics');
const uiThemeManager = document.getElementById('theme-toggle');
const copyBtn = document.getElementById('copy-btn');
const exportBtn = document.getElementById('export-btn');
const pasteBtn = document.getElementById('paste-btn');

const tabNew = document.getElementById('tab-new');
const tabHistory = document.getElementById('tab-history');
const viewCreate = document.getElementById('view-create');
const viewHistory = document.getElementById('view-history');
const historyListContainer = document.getElementById('history-list');
const archiveLens = document.getElementById('archive-lens');
const dimensionBuffer = document.getElementById('resize-handle');

const colorNodes = document.querySelectorAll('.color-node');

let writeDelayTimer;
let currentBufferId = null;
let noteColorPalette = 'default';
let activeResizeState = false;

function applyStoredScaling() {
  chrome.storage.local.get(['popupWidth', 'popupHeight'], (params) => {
    if (params.popupWidth && params.popupHeight) {
      document.body.style.width = params.popupWidth + 'px';
      document.body.style.height = params.popupHeight + 'px';
      document.documentElement.style.width = params.popupWidth + 'px';
      document.documentElement.style.height = params.popupHeight + 'px';
    }
  });
}

applyStoredScaling();

dimensionBuffer.addEventListener('mousedown', (e) => {
  activeResizeState = true;
  e.preventDefault();
});

window.addEventListener('mousemove', (e) => {
  if (activeResizeState) {
    let newW = e.clientX;
    let newH = e.clientY;

    if (newW < 350) newW = 350;
    if (newW > 800) newW = 800;
    if (newH < 450) newH = 450;
    if (newH > 600) newH = 600;

    document.body.style.width = newW + 'px';
    document.body.style.height = newH + 'px';
    document.documentElement.style.width = newW + 'px';
    document.documentElement.style.height = newH + 'px';
  }
});

window.addEventListener('mouseup', () => {
  if (activeResizeState) {
    activeResizeState = false;
    chrome.storage.local.set({
      popupWidth: document.body.offsetWidth,
      popupHeight: document.body.offsetHeight
    });
  }
});

chrome.storage.local.get(['theme'], (envVars) => {
  if (envVars.theme === 'dark') {
    document.documentElement.setAttribute('data-theme', 'dark');
  }
});

function applyColorToPalette(shade) {
  noteColorPalette = shade;
  document.body.setAttribute('data-cat', shade);

  colorNodes.forEach(knob => {
    if (knob.dataset.shade === shade) {
      knob.classList.add('active-color-node');
    } else {
      knob.classList.remove('active-color-node');
    }
  });
}

colorNodes.forEach(node => {
  node.addEventListener('click', (e) => {
    applyColorToPalette(e.target.dataset.shade);
    if (activeDraftBuffer.value.trim().length > 0) {
      handleDataPersistence();
    }
  });
});

function contentObserver() {
  activeDraftBuffer.focus();
  const rawText = activeDraftBuffer.value;
  const cCount = rawText.length;
  const wCount = rawText.trim() === '' ? 0 : rawText.trim().split(/\s+/).length;
  contentMetrics.textContent = `${wCount} w | ${cCount} c`;
}

chrome.storage.local.get(['storedArchives', 'lastActiveId'], (payload) => {
  const archives = payload.storedArchives || [];
  if (payload.lastActiveId) {
    const freshDraft = archives.find(a => a.id === payload.lastActiveId);
    if (freshDraft) {
      activeDraftBuffer.value = freshDraft.content;
      currentBufferId = freshDraft.id;
      applyColorToPalette(freshDraft.categoryColor || 'default');
    }
  } else {
    applyColorToPalette('default');
  }
  contentObserver();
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
        timestamp: Date.now(),
        categoryColor: noteColorPalette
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
          archivesCollection[idx].categoryColor = noteColorPalette;
          const movingItem = archivesCollection.splice(idx, 1)[0];
          archivesCollection.unshift(movingItem);
        }
      }
    }
    chrome.storage.local.set({ storedArchives: archivesCollection, lastActiveId: currentBufferId });
  });
}

function processSearchFiltration(query, dataArray) {
  const sanitized = query.toLowerCase().trim();
  if (sanitized === '') return dataArray;

  const matches = [];
  for (let idx = 0; idx < dataArray.length; idx++) {
    const subject = dataArray[idx];
    if (subject.content.toLowerCase().indexOf(sanitized) !== -1) {
      matches.push(subject);
    }
  }
  return matches;
}

function renderHistoryList(filterTerm = '') {
  chrome.storage.local.get(['storedArchives'], (layerWrapper) => {
    const historicalEntries = layerWrapper.storedArchives || [];
    const refinedEntries = processSearchFiltration(filterTerm, historicalEntries);

    historyListContainer.innerHTML = '';

    if (refinedEntries.length === 0) {
      const emptyIndicator = document.createElement('div');
      emptyIndicator.textContent = filterTerm ? 'No matching memories.' : 'No archives found.';
      emptyIndicator.style.opacity = '0.5';
      emptyIndicator.style.fontSize = '13px';
      emptyIndicator.style.textAlign = 'center';
      emptyIndicator.style.marginTop = '20px';
      historyListContainer.appendChild(emptyIndicator);
      return;
    }

    refinedEntries.forEach(record => {
      const nodeBlock = document.createElement('div');
      nodeBlock.className = 'history-item';
      nodeBlock.dataset.shade = record.categoryColor || 'default';

      const briefNode = document.createElement('div');
      briefNode.className = 'history-preview';
      briefNode.textContent = record.content.replace(/\n/g, ' ').substring(0, 60) || 'Empty string';

      const timeNode = document.createElement('div');
      timeNode.className = 'history-time';
      const parsedMoment = new Date(record.timestamp);
      timeNode.textContent = `${parsedMoment.toLocaleDateString()} ${parsedMoment.toLocaleTimeString()}`;

      const scrubBtn = document.createElement('button');
      scrubBtn.className = 'delete-btn';
      scrubBtn.textContent = '×';
      scrubBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const trimIdx = historicalEntries.findIndex(i => i.id === record.id);
        if (trimIdx !== -1) {
          historicalEntries.splice(trimIdx, 1);
          chrome.storage.local.set({ storedArchives: historicalEntries }, () => {
            renderHistoryList(archiveLens.value);
            if (currentBufferId === record.id) {
              currentBufferId = null;
              activeDraftBuffer.value = '';
              applyColorToPalette('default');
              contentObserver();
            }
          });
        }
      });

      nodeBlock.appendChild(briefNode);
      nodeBlock.appendChild(timeNode);
      nodeBlock.appendChild(scrubBtn);

      nodeBlock.addEventListener('click', () => {
        currentBufferId = record.id;
        activeDraftBuffer.value = record.content;
        applyColorToPalette(record.categoryColor || 'default');
        contentObserver();
        tabNew.click();
      });

      historyListContainer.appendChild(nodeBlock);
    });
  });
}

archiveLens.addEventListener('input', (e) => {
  renderHistoryList(e.target.value);
});

activeDraftBuffer.addEventListener('input', () => {
  clearTimeout(writeDelayTimer);
  contentObserver();
  writeDelayTimer = setTimeout(handleDataPersistence, 500);
});

tabNew.addEventListener('click', () => {
  tabNew.classList.add('active');
  tabHistory.classList.remove('active');
  viewCreate.classList.add('active-view');
  viewHistory.classList.remove('active-view');
  contentObserver();
});

tabHistory.addEventListener('click', () => {
  tabHistory.classList.add('active');
  tabNew.classList.remove('active');
  viewHistory.classList.add('active-view');
  viewCreate.classList.remove('active-view');
  archiveLens.value = '';
  renderHistoryList();
});

uiThemeManager.addEventListener('click', () => {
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
      contentObserver();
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