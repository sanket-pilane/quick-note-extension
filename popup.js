document.addEventListener('DOMContentLoaded', () => {
  const noteArea = document.getElementById('note-area');
  const saveBtn = document.getElementById('save-btn');
  const status = document.getElementById('status');

  chrome.storage.local.get(['quickNote'], (result) => {
    if (result.quickNote) {
      noteArea.value = result.quickNote;
    }
  });

  saveBtn.addEventListener('click', () => {
    const note = noteArea.value;
    chrome.storage.local.set({ quickNote: note }, () => {
      status.textContent = 'Note saved!';
      setTimeout(() => {
        status.textContent = '';
      }, 2000);
    });
  });
});