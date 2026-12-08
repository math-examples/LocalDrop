// LocalDrop — UI Controller (iPhone-optimized)

export class UI {
    showScreen(name) {
        document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
        document.getElementById(`screen-${name}`).classList.add('active');
    }

    showQRArea() {
        document.getElementById('qr-area').classList.remove('hidden');
        document.getElementById('scanner-area').classList.add('hidden');
        document.getElementById('paste-area').classList.add('hidden');
    }

    showScanner() {
        document.getElementById('scanner-area').classList.remove('hidden');
        document.getElementById('qr-area').classList.add('hidden');
        document.getElementById('paste-area').classList.add('hidden');
    }

    hideScanner() {
        document.getElementById('scanner-area').classList.add('hidden');
    }

    showPasteArea() {
        document.getElementById('paste-area').classList.remove('hidden');
        document.getElementById('qr-area').classList.add('hidden');
        document.getElementById('scanner-area').classList.add('hidden');
    }

    displayQR(data) {
  const container = document.getElementById('qr-container');
  container.innerHTML = '';
  // QRCode is now globally available from qrcode.min.js
  if (typeof window.QRCode !== 'undefined') {
    new window.QRCode(container, {
      text: data, width: 220, height: 220,
      colorDark: '#000000', colorLight: '#ffffff',
      correctLevel: window.QRCode.CorrectLevel.M
    });
  } else {
    console.error('QRCode library not loaded!');
  }
}

    displayCode(code) {
        document.getElementById('code-text').value = code;
    }

    setStatus(text, connected) {
        const badge = document.getElementById('status-badge');
        badge.textContent = text;
        badge.className = 'status-badge' + (connected ? ' connected' : '');
    }

    updateCounts(sent, received) {
        document.getElementById('send-count').textContent = sent;
        document.getElementById('recv-count').textContent = received;
    }

    addSendingFile(file) {
        const queue = document.getElementById('send-queue');
        const div = document.createElement('div');
        div.className = 'file-item';
        div.id = `file-${file.id}`;
        div.innerHTML = `
            <div class="file-icon-wrap">📄</div>
            <div class="file-info">
                <div class="file-name">${this._escape(file.name)}</div>
                <div class="file-meta" id="meta-${file.id}">0% • ${this._formatBytes(file.size)}</div>
                <div class="file-progress"><div class="file-progress-bar" id="prog-${file.id}" style="width:0%"></div></div>
            </div>
            <div class="file-actions">
                <button class="btn-pause" data-id="${file.id}" data-state="playing">⏸</button>
                <button class="btn-cancel" data-id="${file.id}">✕</button>
            </div>
        `;
        queue.appendChild(div);

        // 绑定事件
        div.querySelector('.btn-pause').onclick = (e) => {
            const btn = e.target;
            const id = btn.dataset.id;
            if (btn.dataset.state === 'playing') {
                btn.textContent = '▶'; btn.dataset.state = 'paused';
                // 通知 main.js 调用 transfer.pause(id)
                window.dispatchEvent(new CustomEvent('localdrop-pause', { detail: { id } }));
            } else {
                btn.textContent = '⏸'; btn.dataset.state = 'playing';
                window.dispatchEvent(new CustomEvent('localdrop-resume', { detail: { id } }));
            }
        };
        div.querySelector('.btn-cancel').onclick = (e) => {
            const id = e.target.dataset.id;
            window.dispatchEvent(new CustomEvent('localdrop-cancel', { detail: { id } }));
            div.remove();
        };
    }

    updateProgress(id, percent) {
        const bar = document.getElementById(`prog-${id}`);
        if (bar) bar.style.width = percent + '%';
        const meta = document.getElementById(`meta-${id}`);
        if (meta && meta.textContent.includes('%')) {
            const size = meta.textContent.split('•')[1]?.trim() || '';
            meta.textContent = `${percent}% • ${size}`;
        }
    }

    setProgressDone(id) {
        const bar = document.getElementById(`prog-${id}`);
        if (bar) { bar.style.width = '100%'; bar.classList.add('done'); }
        const meta = document.getElementById(`meta-${id}`);
        if (meta) meta.textContent = '✓ Complete';
    }

    addReceivedFile(file) {
        const queue = document.getElementById('receive-queue');
        const hint = queue.querySelector('.empty-hint');
        if (hint) hint.remove();

        const div = document.createElement('div');
        div.className = 'file-item';
        div.innerHTML = `
            <div class="file-icon-wrap">📄</div>
            <div class="file-info">
                <div class="file-name">${this._escape(file.name)}</div>
                <div class="file-meta">${this._formatBytes(file.size)}</div>
            </div>
            <a class="btn-download" href="${file.url}" download="${this._escape(file.name)}">Save</a>
        `;
        queue.appendChild(div);
    }

    toast(msg) {
        const t = document.getElementById('toast');
        t.textContent = msg;
        t.classList.remove('hidden');
        // Haptic feedback if available
        if (navigator.vibrate) navigator.vibrate(10);
        setTimeout(() => t.classList.add('hidden'), 2500);
    }

    _formatBytes(bytes) {
        if (bytes === 0) return '0 B';
        const k = 1024, sizes = ['B','KB','MB','GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
    }

    _escape(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }
}