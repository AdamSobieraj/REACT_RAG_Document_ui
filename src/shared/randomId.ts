// A unique client-side id that works on non-secure origins too.
// crypto.randomUUID exists only in secure contexts (https or localhost), so on
// a plain http deployment (e.g. the published image reached by a LAN IP) the
// first send would throw a TypeError. The Math.random fallback is not
// cryptographic — these ids only disambiguate local messages/threads and never
// carry security weight.
export function randomId(): string {
  const cryptoObj = globalThis.crypto
  if (cryptoObj !== undefined && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  // v4-shaped id from Math.random: version nibble 4, variant nibble [89ab].
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
  })
}
