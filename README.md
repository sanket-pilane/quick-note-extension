# Quick Note Extension

A lightweight, efficient Chrome extension built with **Manifest V3** that lets you save and persist quick notes directly from the browser toolbar.

---

## 🚀 Features

- **Persistent Storage:** Notes are saved using `chrome.storage.local` and remain after closing the browser.
- **Modern UI:** Clean, responsive interface optimized for Chrome on Ubuntu.
- **Real-time Feedback:** Visual "Note saved!" confirmation when saving.
- **Auto-load:** Automatically loads your last saved note when the popup opens.

---

## 🛠️ Tech Stack

| Component | Technology |
| :--- | :--- |
| **Manifest** | Manifest V3 |
| **Frontend** | HTML5, CSS3 |
| **Logic** | Vanilla JavaScript |
| **API** | Chrome Storage API |

---

## 📂 Project Structure

```text
quick-note-extension/
├── manifest.json    # Extension configuration
├── popup.html       # Popup UI structure
├── style.css        # Popup styling
├── popup.js         # Extension logic
├── icon.png         # Extension icon
└── README.md        # Documentation
```

---

## 🔧 Installation & Setup

1. Clone the repository:

```bash
git clone https://github.com/YOUR_USERNAME/quick-note-extension.git
cd quick-note-extension
```

2. Load the extension in Chrome:

	- Open `chrome://extensions/` in Chrome.
	- Enable **Developer mode** (toggle in the top right).
	- Click **Load unpacked** and select the `quick-note-extension` folder.
	- Optionally click the Extensions (puzzle piece) icon and pin Quick Note.

---

## 📜 Development Workflow

This project follows a feature-branching Git workflow. Key branches used during development included:

- `feature/manifest` — Initial setup of the extension manifest.
- `feature/ui` — Development of the HTML structure and CSS styling.
- `feature/logic` — Implementation of storage and event handling.
- `fix/popup-styling` — UI fixes for consistent rendering.

Note: The project follows a strict "no-comments" policy in source files to maintain a clean codebase.

---

If you'd like, I can also run a quick lint/format check or open the popup to verify the text renders correctly.
