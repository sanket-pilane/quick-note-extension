const noteInput = document.getElementById('note-input');
const charCount = document.getElementById('char-count');
const themeToggle = document.getElementById('theme-toggle');
const copyBtn = document.getElementById('copy-btn');
const exportBtn = document.getElementById('export-btn');

let timeoutId;

chrome.storage.local.get(['noteContent', 'theme'], (result) => {
  if (result.theme === 'dark') {
    document.documentElement.setAttribute('data-theme', 'dark');
  }
  if (result.noteContent) {
    noteInput.value = result.noteContent;
    charCount.textContent = `${result.noteContent.length} chars`;
  }
});

noteInput.addEventListener('input', () => {
  clearTimeout(timeoutId);
  const currentLength = noteInput.value.length;
  charCount.textContent = `${currentLength} chars`;
  timeoutId = setTimeout(() => {
    chrome.storage.local.set({ noteContent: noteInput.value });
  }, 500);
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

copyBtn.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(noteInput.value);
    const originalText = copyBtn.textContent;
    copyBtn.textContent = 'Copied!';
    setTimeout(() => {
      copyBtn.textContent = originalText;
    }, 1500);
  } catch (err) { }
});

exportBtn.addEventListener('click', () => {
  const blob = new Blob([noteInput.value], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  chrome.downloads.download({
    url: url,
    filename: 'note.txt',
    saveAs: true
  });
});