// LocalDrop — Transfer module with parallel + pause/resume
export class Transfer {
    constructor() {
        this.channel = null;
        this._listeners = {};
        this._recvBuffers = new Map();
        this._recvMeta = new Map();
        this._sendStates = new Map();
        this._chunkSize = 16 * 1024;
        this._currentRecvId = null;
    }

    on(event, cb) {
        if (!this._listeners[event]) this._listeners[event] = [];
        this._listeners[event].push(cb);
    }

    _emit(event, data) { this._listeners[event]?.forEach(cb => cb(data)); }

    setupChannel(channel) {
        this.channel = channel;
        this.channel.binaryType = 'arraybuffer';
        this.channel.bufferedAmountLowThreshold = 256 * 1024;
        this.channel.onopen = () => this._emit('connected');
        this.channel.onclose = () => this._emit('disconnected');
        this.channel.onmessage = (e) => this._handleMessage(e.data);
        // ✅ If already open (offerer side), emit immediately
        if (this.channel.readyState === 'open') {
            setTimeout(() => this._emit('connected'), 0);
        }
    }

    sendFile(file, id, onProgress) {
        return new Promise((resolve, reject) => {
            if (!this.channel || this.channel.readyState !== 'open') {
                reject(new Error('Channel not open'));
                return;
            }
            // Send metadata
            this.channel.send(JSON.stringify({
                type: 'meta', id, name: file.name, size: file.size,
                mime: file.type || 'application/octet-stream'
            }));
            // Initialize send state
            this._sendStates.set(id, {
                file, offset: 0, paused: false, cancelled: false,
                onProgress, resolve, reject, reader: new FileReader()
            });
            // Start sending
            this._pumpNext(id);
        });
    }

    _pumpNext(id) {
        const state = this._sendStates.get(id);
        if (!state || state.cancelled) return;
        if (state.paused) return;
        // Backpressure check
        if (this.channel.bufferedAmount > this.channel.bufferedAmountLowThreshold) {
            this.channel.addEventListener('bufferedamountlow', () => this._pumpNext(id), { once: true });
            return;
        }
        if (state.offset >= state.file.size) {
            this.channel.send(JSON.stringify({ type: 'eof', id }));
            this._emit('transfer-complete', { id, name: state.file.name });
            state.resolve();
            this._sendStates.delete(id);
            return;
        }
        const slice = state.file.slice(state.offset, state.offset + this._chunkSize);
        state.reader.readAsArrayBuffer(slice);
        state.reader.onload = (e) => {
            if (state.cancelled) return;
            const idBytes = new TextEncoder().encode(id);
            const header = new ArrayBuffer(4);
            new DataView(header).setUint32(0, idBytes.length);
            const combined = this._concatBuffers([header, idBytes, e.target.result]);
            this.channel.send(combined);
            state.offset += e.target.result.byteLength;
            if (state.onProgress) state.onProgress(Math.round((state.offset / state.file.size) * 100));
            this._pumpNext(id);
        };
        state.reader.onerror = () => { state.reject(state.reader.error); this._sendStates.delete(id); };
    }

    pause(id) {
        const state = this._sendStates.get(id);
        if (state) state.paused = true;
    }

    resume(id) {
        const state = this._sendStates.get(id);
        if (state && state.paused) {
            state.paused = false;
            this._pumpNext(id);
        }
    }

    cancel(id) {
        const state = this._sendStates.get(id);
        if (state) {
            state.cancelled = true;
            state.reject(new Error('Cancelled'));
        }
        this._sendStates.delete(id);
        if (this.channel) this.channel.send(JSON.stringify({ type: 'cancel', id }));
    }

    _handleMessage(data) {
        if (typeof data === 'string') {
            const msg = JSON.parse(data);
            if (msg.type === 'meta') {
                this._currentRecvId = msg.id;
                this._recvMeta.set(msg.id, { name: msg.name, size: msg.size, mime: msg.mime, received: 0 });
                this._recvBuffers.set(msg.id, []);
                this._emit('file-start', { id: msg.id, name: msg.name, size: msg.size });
            } else if (msg.type === 'eof') {
                this._assembleFile(msg.id);
            } else if (msg.type === 'cancel') {
                this._recvBuffers.delete(msg.id);
                this._recvMeta.delete(msg.id);
                this._emit('transfer-cancelled', { id: msg.id });
            }
        } else {
            const view = new DataView(data);
            const idLen = view.getUint32(0);
            const idBytes = new Uint8Array(data, 4, idLen);
            const id = new TextDecoder().decode(idBytes);
            const chunk = data.slice(4 + idLen);
            const meta = this._recvMeta.get(id);
            if (!meta) return;
            this._recvBuffers.get(id).push(chunk);
            meta.received += chunk.byteLength;
            this._emit('progress', { id, percent: Math.round((meta.received / meta.size) * 100), receiving: true });
        }
    }

    _assembleFile(id) {
        const meta = this._recvMeta.get(id);
        const chunks = this._recvBuffers.get(id);
        if (!meta || !chunks) return;
        const blob = new Blob(chunks, { type: meta.mime });
        const url = URL.createObjectURL(blob);
        this._emit('file-received', { id, name: meta.name, size: meta.size, url, blob });
        this._emit('receive-complete', { id, name: meta.name });
        this._recvBuffers.delete(id);
        this._recvMeta.delete(id);
    }

    _concatBuffers(buffers) {
        const total = buffers.reduce((s, b) => s + b.byteLength, 0);
        const result = new Uint8Array(total);
        let offset = 0;
        buffers.forEach(b => { result.set(new Uint8Array(b), offset); offset += b.byteLength; });
        return result.buffer;
    }

    disconnect() {
        if (this.channel) try { this.channel.close(); } catch(e){}
        this.channel = null;
        this._sendStates.clear();
        this._recvBuffers.clear();
        this._recvMeta.clear();
    }
}