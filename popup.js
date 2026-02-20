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

const aiKeyToggle = document.getElementById('ai-key-toggle');
const aiKeyDrawer = document.getElementById('ai-key-drawer');
const geminiKeyInput = document.getElementById('gemini-key-input');
const saveKeyBtn = document.getElementById('save-key-btn');
const micBtn = document.getElementById('mic-btn');
const apiStatusField = document.getElementById('api-status');

const colorNodes = document.querySelectorAll('.color-node');

let writeDelayTimer;
let currentBufferId = null;
let noteColorPalette = 'default';
let activeResizeState = false;

let geminiSecretKey = '';
let isRecordingManager = false;
let audioCaptureEngine = null;
let debounceController = null;
let lastDeterminedText = '';
let processingOrchestrator = false;

let debounceQueue = [];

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

chrome.storage.local.get(['theme', 'geminiKey'], (envVars) => {
  if (envVars.theme === 'dark') {
    document.documentElement.setAttribute('data-theme', 'dark');
  }
  if (envVars.geminiKey) {
    geminiSecretKey = envVars.geminiKey;
    geminiKeyInput.value = geminiSecretKey;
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
  const rawText = activeDraftBuffer.value || '';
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
      lastDeterminedText = freshDraft.content;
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
              lastDeterminedText = '';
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
        lastDeterminedText = record.content;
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
  lastDeterminedText = activeDraftBuffer.value;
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

aiKeyToggle.addEventListener('click', () => {
  aiKeyDrawer.classList.toggle('open');
});

async function healthCheckRequest(keyParam) {
  apiStatusField.textContent = 'Verifying...';
  apiStatusField.className = 'status-indicator';

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${keyParam}`;
  const payload = {
    contents: [{ parts: [{ text: "Respond with OK." }] }]
  };

  try {
    const probeCall = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    console.log('Health check response:', probeCall);

    if (probeCall.ok) {
      uiStateEmitter('System Ready', true);
    } else {
      const errorDetails = await probeCall.json();
      console.error('Health check error details:', errorDetails);
      uiStateEmitter(`Invalid Key: ${errorDetails.error.message}`, false);
    }
  } catch (err) {
    console.error('Health check network error:', err);
    uiStateEmitter(`Network Error: ${err.message}`, false);
  }
}

function uiStateEmitter(msg, isGood) {
  apiStatusField.textContent = msg;
  if (isGood) {
    apiStatusField.className = 'status-indicator status-good';
  } else {
    apiStatusField.className = 'status-indicator status-bad';
  }
}

function isValidApiKey(key) {
  const apiKeyPattern = /^[A-Za-z0-9_-]{39}$/; // Example pattern for API keys
  return apiKeyPattern.test(key);
}

saveKeyBtn.addEventListener('click', () => {
  const typedVal = geminiKeyInput.value.trim();
  if (!isValidApiKey(typedVal)) {
    alert('Invalid API key format. Please check and try again.');
    return;
  }
  if (typedVal.length > 5) {
    geminiSecretKey = typedVal;
    chrome.storage.local.set({ geminiKey: geminiSecretKey }, () => {
      healthCheckRequest(geminiSecretKey);
    });
  }
});

function localIntentGuard(transcriptChunk) {
  const normChunk = transcriptChunk.toLowerCase().trim();
  let bypassNetwork = false;

  if (/(clear all|delete all)/i.test(normChunk)) {
    lastDeterminedText = '';
    bypassNetwork = true;
  } else if (/(new line|next line)/i.test(normChunk)) {
    lastDeterminedText += '\n';
    bypassNetwork = true;
  } else if (/(delete last word)/i.test(normChunk)) {
    const bits = lastDeterminedText.trim().split(/\s+/);
    bits.pop();
    lastDeterminedText = bits.join(' ') + ' ';
    bypassNetwork = true;
  } else if (/(capitalize all)/i.test(normChunk)) {
    lastDeterminedText = lastDeterminedText.toUpperCase();
    bypassNetwork = true;
  } else if (/(lowercase all)/i.test(normChunk)) {
    lastDeterminedText = lastDeterminedText.toLowerCase();
    bypassNetwork = true;
  }

  return bypassNetwork;
}

async function dispatchToGemini(finalSegment) {
  if (!geminiSecretKey || processingOrchestrator) {
    debounceQueue.push(finalSegment);
    return;
  }

  processingOrchestrator = true;
  updateInterfaceState('start');

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiSecretKey}`;
  const payload = {
    contents: [{
      parts: [{
        text: `You are an Intelligent Note Assistant. Refine the following dictated chunk natively or execute semantic commands strictly on this chunk. Return ONLY the final updated chunk. No conversational filler, no markdown.
        
DICTATED CHUNK:
"${finalSegment}"`
      }]
    }]
  };

  try {
    const rawCall = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (rawCall.ok) {
      const data = await rawCall.json();
      const resultString = data.candidates[0]?.content?.parts[0]?.text?.trim();
      handleAssistantResponse(resultString, finalSegment, null);
    } else {
      const errorDetails = await rawCall.json();
      console.error('Gemini API Error:', errorDetails);
      updateInterfaceState('error');
    }
  } catch (err) {
    console.error('Network Error:', err);
    updateInterfaceState('error');
  } finally {
    processingOrchestrator = false;
    updateInterfaceState('complete');
    if (debounceQueue.length > 0) {
      const nextSegment = debounceQueue.shift();
      executeAIPolish(nextSegment);
    }
  }
}

function handleAssistantResponse(refinedSegment, originalSegment, errorStatus) {
  processingOrchestrator = false;
  activeDraftBuffer.classList.remove('processing-glow');

  if (errorStatus) {
    activeDraftBuffer.classList.add('error-glow');
    activeDraftBuffer.title = errorStatus;
  } else if (refinedSegment && refinedSegment.length > 0) {
    activeDraftBuffer.title = "";

    const targetPattern = originalSegment.trim();
    if (targetPattern.length > 0 && lastDeterminedText.endsWith(targetPattern)) {
      lastDeterminedText = lastDeterminedText.substring(0, lastDeterminedText.length - targetPattern.length) + refinedSegment;
    }
  }

  activeDraftBuffer.value = lastDeterminedText;
  handleDataPersistence();
  contentObserver();
}

async function interfaceCoordinator() {
  if (isRecordingManager) {
    isRecordingManager = false;
    micBtn.classList.remove('mic-on');
    if (audioCaptureEngine) {
      audioCaptureEngine.stop();
    }
    return;
  }

  if (!('webkitSpeechRecognition' in window)) {
    alert('Speech recognition is not supported in this browser. Please use a supported browser like Chrome.');
    return;
  }

  const hasPermission = await requestMicrophonePermission();
  if (!hasPermission) {
    alert('Microphone access is required to use the voice note feature. Please grant microphone permissions in your browser settings.');
    return;
  }

  if (!geminiSecretKey) {
    micBtn.classList.remove('mic-error');
    void micBtn.offsetWidth;
    micBtn.classList.add('mic-error');
    aiKeyDrawer.classList.add('open');
    return;
  }

  isRecordingManager = true;
  micBtn.classList.add('mic-on');

  if (!audioCaptureEngine) {
    audioCaptureEngine = new webkitSpeechRecognition();
    audioCaptureEngine.continuous = true;
    audioCaptureEngine.interimResults = true;

    audioCaptureEngine.onresult = (evt) => {
      let finalChunk = '';
      let interimChunk = '';

      for (let i = evt.resultIndex; i < evt.results.length; ++i) {
        if (evt.results[i].isFinal) {
          finalChunk += evt.results[i][0].transcript;
        } else {
          interimChunk += evt.results[i][0].transcript;
        }
      }

      renderLiveTranscription(interimChunk, lastDeterminedText);

      if (finalChunk.trim().length > 0) {
        clearTimeout(debounceController);
        const capturedNetworkBypass = localIntentGuard(finalChunk);

        if (!capturedNetworkBypass) {
          lastDeterminedText = `${lastDeterminedText} ${finalChunk.trim()}`.trim();
          debounceController = setTimeout(() => {
            executeAIPolish(finalChunk);
          }, 700);
        }
      }
    };

    audioCaptureEngine.onerror = (error) => {
      console.error('Speech recognition error:', error);
      micBtn.classList.add('mic-error');
      isRecordingManager = false;
      micBtn.classList.remove('mic-on');

      if (error.error === 'not-allowed') {
        alert('Microphone access is not allowed. Please check your browser settings and grant microphone permissions to use this feature.');
      } else {
        alert(`Speech recognition error: ${error.error}. Please try again.`);
      }
    };

    audioCaptureEngine.onend = () => {
      if (isRecordingManager) {
        try {
          audioCaptureEngine.start();
        } catch (error) {
          console.error('Error restarting audio capture engine:', error);
          micBtn.classList.add('mic-error');
          isRecordingManager = false;
          micBtn.classList.remove('mic-on');
        }
      }
    };
  }

  try {
    audioCaptureEngine.start();
  } catch (error) {
    console.error('Error starting audio capture engine:', error);
    micBtn.classList.add('mic-error');
    isRecordingManager = false;
    micBtn.classList.remove('mic-on');
  }
}

micBtn.addEventListener('click', interfaceCoordinator);

async function clipboardSnatcher() {
  try {
    const grabbedMaterial = await navigator.clipboard.readText();
    if (grabbedMaterial) {
      activeDraftBuffer.value += grabbedMaterial;
      lastDeterminedText = activeDraftBuffer.value;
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

async function requestMicrophonePermission() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach(track => track.stop()); // Immediately stop the stream after permission is granted
    return true;
  } catch (error) {
    console.error('Microphone permission request failed:', error);
    return false;
  }
}

async function initializeVoiceEngine() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach(track => track.stop());
    startVoiceCapture();
  } catch (err) {
    if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
      chrome.tabs.create({ url: 'permissions.html' });
    }
  }
}

document.getElementById('mic-btn').addEventListener('click', () => {
  initializeVoiceEngine();
});

function renderLiveTranscription(interim, final) {
  const liveVisualizerBuffer = interim || '';
  const finalText = final || '';
  activeDraftBuffer.value = `${finalText} ${liveVisualizerBuffer}`.trim();
}

function updateInterfaceState(state) {
  const progressBar = document.getElementById('gemini-progress-bar');
  if (state === 'start') {
    progressBar.style.width = '0';
    progressBar.style.transition = 'none';
    progressBar.offsetHeight; // Trigger reflow
    progressBar.style.transition = 'width 0.4s ease';
    progressBar.style.width = '100%';
  } else if (state === 'complete') {
    progressBar.style.width = '0';
  } else if (state === 'error') {
    progressBar.classList.add('error');
    setTimeout(() => {
      progressBar.style.width = '0';
      progressBar.classList.remove('error');
    }, 2000);
  }
}

async function executeAIPolish(finalSegment) {
  if (!geminiSecretKey || processingOrchestrator) {
    debounceQueue.push(finalSegment);
    return;
  }

  processingOrchestrator = true;
  updateInterfaceState('start');

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${geminiSecretKey}`;
  const payload = {
    contents: [{
      parts: [{
        text: `You are an Intelligent Note Assistant. Refine the following dictated chunk natively or execute semantic commands strictly on this chunk. Return ONLY the final updated chunk. No conversational filler, no markdown.
        
DICTATED CHUNK:
"${finalSegment}"`
      }]
    }]
  };

  try {
    const rawCall = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (rawCall.ok) {
      const data = await rawCall.json();
      const resultString = data.candidates[0]?.content?.parts[0]?.text?.trim();
      handleAssistantResponse(resultString, finalSegment, null);
    } else {
      const errorDetails = await rawCall.json();
      console.error('Gemini API Error:', errorDetails);
      updateInterfaceState('error');
    }
  } catch (err) {
    console.error('Network Error:', err);
    updateInterfaceState('error');
  } finally {
    processingOrchestrator = false;
    updateInterfaceState('complete');
    if (debounceQueue.length > 0) {
      const nextSegment = debounceQueue.shift();
      executeAIPolish(nextSegment);
    }
  }
}