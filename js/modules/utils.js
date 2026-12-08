// LocalDrop — Utilities
export function compress(str) {
  // Simple base64 encode — no double encoding!
  return btoa(unescape(encodeURIComponent(str)));
}

export function decompress(str) {
  try {
    return decodeURIComponent(escape(atob(str)));
  } catch(e) {
    // Fallback: try raw atob in case it was compressed differently
    try { return atob(str); } catch(e2) { return str; }
  }
}

export function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024, sizes = ['B','KB','MB','GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}