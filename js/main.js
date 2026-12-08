import { Signaling } from './modules/signaling.js';
import { Transfer } from './modules/transfer.js';
import { UI } from './modules/ui.js';
import { compress, decompress, formatBytes } from './modules/utils.js';

class LocalDrop {
    constructor() {
        this.signaling = new Signaling();
        this.transfer = new Transfer();
        this.ui = new UI();
        this._sendCount = 0;
        this._recvCount = 0;
        this._pasteMode = 'offer'; // 'offer' or 'answer'
        this._wireEvents();
        this._wireTransferEvents();
    }

    _wireEvents() {
        // Generate offer
        document.getElementById('btn-generate-offer').onclick = async () => {
            this.ui.showQRArea();
            this.ui.toast('Generating connection code...');
            try {
                const offer = await this.signaling.createOffer();
                const compressed = compress(offer);
                this.ui.displayQR(compressed);
                this.ui.displayCode(compressed);
                this.ui.toast('Code ready — share it with the other device');
            } catch(e) {
                this.ui.toast('Failed to generate code');
                console.error(e);
            }
        };

        // Scan QR
        document.getElementById('btn-scan-qr').onclick = async () => {
            this.ui.showScanner();
            try {
                const result = await this.signaling.scanQR();
                await this._handleCode(result);
            } catch(e) {
                this.ui.toast('Scan cancelled');
                this.ui.hideScanner();
            }
        };

        // Stop scan
        document.getElementById('btn-stop-scan').onclick = () => {
            this.signaling.stopScan();
            this.ui.hideScanner();
        };

        // Paste code
        document.getElementById('btn-paste-code').onclick = () => {
            this._pasteMode = 'offer';
            this.ui.showPasteArea();
        };

        // Submit pasted code — handles BOTH offer and answer modes
        document.getElementById('btn-submit-code').onclick = async () => {
            const code = document.getElementById('paste-input').value.trim();
            if (!code) { this.ui.toast('Please paste a connection code'); return; }

            if (this._pasteMode === 'answer') {
                try {
                    const sdp = decompress(code);
                    await this.signaling.acceptAnswer(sdp);
                    this.transfer.setupChannel(this.signaling.getDataChannel());
                    this.ui.toast('Answer accepted! Connecting...');
                    this._pasteMode = 'offer';
                } catch(e) {
                    this.ui.toast('Failed to connect — try again');
                    console.error(e);
                }
            } else {
                await this._handleCode(code);
            }
        };

        // Copy code — modern clipboard API with fallback
        document.getElementById('btn-copy-code').onclick = async () => {
            const text = document.getElementById('code-text');
            try {
                await navigator.clipboard.writeText(text.value);
                this.ui.toast('Copied!');
            } catch(e) {
                text.select();
                document.execCommand('copy');
                this.ui.toast('Copied!');
            }
        };

        // Wait for answer — sets paste mode to 'answer'
        document.getElementById('btn-wait-answer').onclick = () => {
            this.ui.toast('Waiting for other device to connect...');
            this.ui.showPasteArea();
            this._pasteMode = 'answer';
        };

        // Disconnect
        document.getElementById('btn-disconnect').onclick = () => {
            this.transfer.disconnect();
            this.signaling.disconnect();
            this._sendCount = 0; this._recvCount = 0;
            this.ui.updateCounts(0, 0);
            this.ui.showScreen('connect');
            this.ui.setStatus('Not Connected', false);
            this.ui.toast('Disconnected');
        };

        // File drop zone
        const dropZone = document.getElementById('drop-zone');
        const fileInput = document.getElementById('file-input');
        dropZone.onclick = () => fileInput.click();
        fileInput.onchange = (e) => this._handleFiles(e.target.files);
        dropZone.ondragover = (e) => { e.preventDefault(); dropZone.style.borderColor = 'var(--primary)'; dropZone.style.background = 'var(--primary-dim)'; };
        dropZone.ondragleave = () => { dropZone.style.borderColor = 'var(--surface3)'; dropZone.style.background = 'transparent'; };
        dropZone.ondrop = (e) => {
            e.preventDefault();
            dropZone.style.borderColor = 'var(--surface3)';
            dropZone.style.background = 'transparent';
            this._handleFiles(e.dataTransfer.files);
        };

        // Pause/Resume/Cancel events
        window.addEventListener('localdrop-pause', (e) => this.transfer.pause(e.detail.id));
        window.addEventListener('localdrop-resume', (e) => this.transfer.resume(e.detail.id));
        window.addEventListener('localdrop-cancel', (e) => this.transfer.cancel(e.detail.id));
    }

    _wireTransferEvents() {
        this.transfer.on('connected', () => {
            this.ui.showScreen('transfer');
            this.ui.setStatus('Connected', true);
            this.ui.toast('🎉 Connected! Send files anytime');
        });
        this.transfer.on('disconnected', () => {
            this.ui.showScreen('connect');
            this.ui.setStatus('Not Connected', false);
        });
        this.transfer.on('progress', (data) => {
            this.ui.updateProgress(data.id, data.percent);
        });
        this.transfer.on('file-received', (file) => {
            this._recvCount++;
            this.ui.updateCounts(this._sendCount, this._recvCount);
            this.ui.addReceivedFile(file);
        });
        this.transfer.on('transfer-complete', (data) => {
            this.ui.setProgressDone(data.id);
            this.ui.toast(`✅ Sent: ${data.name}`);
        });
        this.transfer.on('receive-complete', (data) => {
            this.ui.toast(`📥 Received: ${data.name}`);
        });
    }

    async _handleCode(code) {
        this.ui.toast('Connecting...');
        const sdp = decompress(code);
        try {
            if (this._isOffer(sdp)) {
                // We received an offer → create answer
                const answer = await this.signaling.createAnswer(sdp);
                const compressed = compress(answer);
                this.ui.displayQR(compressed);
                this.ui.displayCode(compressed);
                this.ui.toast('Answer generated — share it back');
                this.transfer.setupChannel(this.signaling.getDataChannel());
            } else {
                // We received an answer → complete connection
                await this.signaling.acceptAnswer(sdp);
                this.transfer.setupChannel(this.signaling.getDataChannel());
            }
        } catch(e) {
            this.ui.toast('Connection failed — try again');
            console.error(e);
        }
    }

    _isOffer(sdp) {
        try {
            const parsed = JSON.parse(sdp);
            return parsed.type === 'offer';
        } catch(e) {
            return sdp.includes('a=sendonly') || sdp.includes('"type":"offer"');
        }
    }

    async _handleFiles(files) {
        if (!files || files.length === 0) return;
        for (const file of files) {
            const id = 'f_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
            this.ui.addSendingFile({ id, name: file.name, size: file.size });
            try {
                await this.transfer.sendFile(file, id, (percent) => {
                    this.ui.updateProgress(id, percent);
                });
                this._sendCount++;
                this.ui.updateCounts(this._sendCount, this._recvCount);
            } catch(e) {
                this.ui.toast(`Failed: ${file.name}`);
            }
        }
        document.getElementById('file-input').value = '';
    }
}

const app = new LocalDrop();