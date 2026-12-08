// LocalDrop — Transfer module with parallel + pause/resume
export class Transfer {
    constructor() {
        this.channel = null;
        this._listeners = {};
        // 接收端：每个 transferId 独立的 buffer
        this._recvBuffers = new Map();
        this._recvMeta = new Map();
        // 发送端：每个 transferId 独立的发送状态
        this._sendStates = new Map();  // transferId → { file, offset, chunkSize, paused, cancelled, onProgress }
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
        // 背压阈值：降到 256KB 以下触发 bufferedamountlow
        this.channel.bufferedAmountLowThreshold = 256 * 1024;
        this.channel.onopen = () => this._emit('connected');
        this.channel.onclose = () => this._emit('disconnected');
        this.channel.onmessage = (e) => this._handleMessage(e.data);
    }

    // ===== 发送端：并行发送 =====
    sendFile(file, id, onProgress) {
        return new Promise((resolve, reject) => {
            // 发送元数据
            this.channel.send(JSON.stringify({
                type: 'meta', id, name: file.name, size: file.size,
                mime: file.type || 'application/octet-stream'
            }));

            // 初始化发送状态
            this._sendStates.set(id, {
                file, offset: 0, paused: false, cancelled: false,
                onProgress, resolve, reject, reader: new FileReader()
            });

            // 立即开始发送
            this._pumpNext(id);
        });
    }

    // 核心发送循环（带背压）
    _pumpNext(id) {
        const state = this._sendStates.get(id);
        if (!state || state.cancelled) return;
        if (state.paused) return; // 暂停中，不读下一个 chunk

        // 背压检查：缓冲区满了就等排空再继续
        if (this.channel.bufferedAmount > this.channel.bufferedAmountLowThreshold) {
            this.channel.addEventListener('bufferedamountlow', () => this._pumpNext(id), { once: true });
            return;
        }

        if (state.offset >= state.file.size) {
            // 发送 EOF
            this.channel.send(JSON.stringify({ type: 'eof', id }));
            this._emit('transfer-complete', { id, name: state.file.name });
            state.resolve();
            this._sendStates.delete(id);
            return;
        }

        // 读下一个 chunk
        const slice = state.file.slice(state.offset, state.offset + this._chunkSize);
        state.reader.readAsArrayBuffer(slice);
        state.reader.onload = (e) => {
            if (state.cancelled) return;
            // 发送 [4字节 transferId长度][transferId][chunk数据]
            const idBytes = new TextEncoder().encode(id);
            const header = new ArrayBuffer(4);
            new DataView(header).setUint32(0, idBytes.length);
            // 合并 header + id + data
            const combined = this._concatBuffers([header, idBytes, e.target.result]);
            this.channel.send(combined);

            state.offset += e.target.result.byteLength;
            if (state.onProgress) state.onProgress(Math.round((state.offset / state.file.size) * 100));
            // 继续下一个
            this._pumpNext(id);
        };
        state.reader.onerror = () => { state.reject(state.reader.error); this._sendStates.delete(id); };
    }

    // ===== 暂停 / 恢复 / 取消 =====
    pause(id) {
        const state = this._sendStates.get(id);
        if (state) state.paused = true;
    }
    resume(id) {
        const state = this._sendStates.get(id);
        if (state && state.paused) {
            state.paused = false;
            this._pumpNext(id); // 从断点继续
        }
    }
    cancel(id) {
        const state = this._sendStates.get(id);
        if (state) {
            state.cancelled = true;
            state.reject(new Error('Cancelled'));
        }
        this._sendStates.delete(id);
        // 通知接收端
        this.channel.send(JSON.stringify({ type: 'cancel', id }));
    }

    // ===== 接收端 =====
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
            // 二进制 chunk：解析 header 拿到 transferId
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