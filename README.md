# 📁 LocalDrop

**LocalDrop** — Share files locally. No server. No cloud. 100% private.

A privacy-first, peer-to-peer file sharing web app. Everything stays on your local Wi-Fi. Zero bytes leave your network after the initial page load.

## ✨ Features

- 🔒 **Zero Server** — No remote signaling, no STUN/TURN, no fallback relay
- 📡 **True P2P** — WebRTC DataChannel, direct device-to-device
- 🔐 **Encrypted** — Mandatory DTLS encryption by the browser
- 📱 **iPhone-First UI** — iOS-style design, large touch targets, haptic feedback
- 🔄 **Persistent Connection** — Connect once via QR/manual code, send unlimited files in both directions
- 📤📥 **Bidirectional** — Either device can send or receive, anytime
- 📦 **Multi-File Parallel Transfer** — Multiple files transfer concurrently
- ⏸️ **Pause / Resume** — Pause individual transfers, resume from where you left off
- 🧩 **Chunked Transfer** — 16KB chunks with progress tracking
- 📶 **Fully Local Discovery** — QR code or manual code (no mDNS dependency)
- 📦 **No Build Step** — Native ES modules, runs as-is
- 📴 **Offline After Load** — All JS/CSS bundled locally, no CDN calls post-load

## 🌐 Supported Platforms

| Platform | Browser | Status |
|----------|---------|--------|
| iPhone | Safari / Chrome | ✅ |
| Android | Chrome / Firefox | ✅ |
| Mac | Safari / Chrome | ✅ |
| Windows | Chrome / Edge | ✅ |

## 📋 Requirements

- All devices on the **same Wi-Fi network**
- A static file server (Python/Node/PHP) or `file://` (limited on some browsers)
- Modern browser with **WebRTC DataChannel** support
- Camera permission (only for QR scanning — optional)

## 📁 Project Structure

\`\`\`
LocalDrop/
├── index.html
├── manifest.json
├── css/
│   └── style.css
├── js/
│   ├── main.js
│   ├── modules/
│   │   ├── signaling.js
│   │   ├── transfer.js
│   │   ├── ui.js
│   │   └── utils.js
│   └── lib/
│       ├── qrcode.min.js          # QR generation (~10KB)
│       ├── qr-scanner.min.js      # QR scanning (~45KB)
│       └── qr-scanner-worker.min.js  # Scanner worker (required!)
└── README.md
\`\`\`

## 🚀 Quick Start

\`\`\`bash
# Python 3
python -m http.server 8080

# Node.js
npx serve

# PHP
php -S localhost:8080
\`\`\`

Then open `http://<your-local-ip>:8080` on any device.

## 📖 How to Use

1. Both devices open the page (same Wi-Fi)
2. Device A: Tap **"Generate Connection Code"** → shows QR
3. Device B: Tap **"Scan QR Code"** → scans A's QR
4. B gets answer QR → A scans it (or B pastes the code)
5. ✅ Connected! Green bar appears
6. Either side can now send files — unlimited, anytime
7. Send more? Just tap **select files** again — **no new QR needed**

## 🔒 Privacy Guarantees

| Guarantee | How |
|-----------|-----|
| No remote server | `iceServers: []` — no STUN/TURN |
| No IP leak | Only local IP candidates |
| No CDN calls | All libs bundled locally |
| No analytics | Zero tracking code |
| Encrypted | WebRTC mandatory DTLS |
| Files never leave LAN | True P2P |

## 📦 Download Dependencies

\`\`\`bash
# qrcode.min.js
wget https://raw.githubusercontent.com/davidshimjs/qrcodejs/master/qrcode.min.js -O js/lib/qrcode.min.js

# qr-scanner.min.js + worker
wget https://raw.githubusercontent.com/nimiq/qr-scanner/master/qr-scanner.min.js -O js/lib/qr-scanner.min.js
wget https://raw.githubusercontent.com/nimiq/qr-scanner/master/qr-scanner-worker.min.js -O js/lib/qr-scanner-worker.min.js
\`\`\`

## 📜 License

MIT