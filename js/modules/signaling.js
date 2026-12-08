// LocalDrop — Signaling via QR / Manual (zero server)
import { QRCode } from '../lib/qrcode.mjs';
import QrScanner from '../lib/qr-scanner.min.js';

// 显式指定 worker 路径，确保主库能找到同目录下的 worker 文件
QrScanner.WORKER_PATH = '../lib/qr-scanner-worker.min.js';

export class Signaling {
    constructor() {
        this.peer = null;
        this.dataChannel = null;
        this._scanner = null;
    }

    _createPeer() {
        // ❌ No iceServers = ONLY local IP candidates. No STUN/TURN. Zero remote calls.
        this.peer = new RTCPeerConnection({ iceServers: [] });
    }

    async createOffer() {
        this._createPeer();
        this.dataChannel = this.peer.createDataChannel('localdrop', { ordered: true });

        const offer = await this.peer.createOffer();
        await this.peer.setLocalDescription(offer);
        await this._waitForIce();

        return JSON.stringify({
            type: 'offer',
            sdp: this.peer.localDescription.sdp
        });
    }

    async createAnswer(offerStr) {
        const offer = typeof offerStr === 'string' && offerStr.startsWith('{')
            ? JSON.parse(offerStr) : { type: 'offer', sdp: offerStr };

        this._createPeer();
        this.peer.ondatachannel = (e) => { this.dataChannel = e.channel; };

        await this.peer.setRemoteDescription({ type: 'offer', sdp: offer.sdp });
        const answer = await this.peer.createAnswer();
        await this.peer.setLocalDescription(answer);
        await this._waitForIce();

        return JSON.stringify({
            type: 'answer',
            sdp: this.peer.localDescription.sdp
        });
    }

    async acceptAnswer(answerStr) {
        const answer = typeof answerStr === 'string' && answerStr.startsWith('{')
            ? JSON.parse(answerStr) : { type: 'answer', sdp: answerStr };
        await this.peer.setRemoteDescription({ type: 'answer', sdp: answer.sdp });
    }

    getDataChannel() {
        return this.dataChannel;
    }

    getPeer() {
        return this.peer;
    }

    _waitForIce() {
        return new Promise((resolve) => {
            if (this.peer.iceGatheringState === 'complete') resolve();
            else {
                this.peer.onicegatheringstatechange = () => {
                    if (this.peer.iceGatheringState === 'complete') resolve();
                };
            }
        });
    }

    async scanQR() {
        return new Promise((resolve, reject) => {
            const video = document.getElementById('qr-video');
            // qr-scanner lib (bundled locally)
            if (typeof QrScanner === 'undefined') {
                // Fallback: try dynamic import
                import('../lib/qr-scanner.min.js').then(() => {
                    this._startScanner(video, resolve, reject);
                }).catch(reject);
            } else {
                this._startScanner(video, resolve, reject);
            }
        });
    }

    _startScanner(video, resolve, reject) {
        this._scanner = new QrScanner(video, (result) => {
            this.stopScan();
            resolve(result);
        }, { highlightScanRegion: false, returnDetailedScanResult: false });
        this._scanner.start();
    }

    stopScan() {
        if (this._scanner) {
            this._scanner.stop();
            this._scanner.destroy();
            this._scanner = null;
        }
    }

    disconnect() {
        if (this.dataChannel) { try { this.dataChannel.close(); } catch(e){} }
        if (this.peer) { try { this.peer.close(); } catch(e){} }
        this.dataChannel = null;
        this.peer = null;
    }
}