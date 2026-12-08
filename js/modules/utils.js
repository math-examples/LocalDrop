// LocalDrop — Utilities

export function compress(str) {
    return btoa(encodeURIComponent(str));
}

export function decompress(str) {
    try {
        return decodeURIComponent(atob(str));
    } catch(e) {
        return str;
    }
}

export function formatBytes(bytes) {
    if (bytes === 0) return '0 B';
    const k = 1024, sizes = ['B','KB','MB','GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}