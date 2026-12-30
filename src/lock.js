// Locks a result so that only the owner's panel can read it. The repository is public: it holds the public key and the locked
// results. The private key is only in the owner's private file. Works in Node and in every current browser.
const { subtle } = globalThis.crypto;
const RSA = { name: 'RSA-OAEP', hash: 'SHA-256' };
export const toText = (data) => { let text = ''; for (let i = 0; i < data.length; i += 8192) text += String.fromCharCode(...data.subarray(i, i + 8192)); return btoa(text); };
export const toBytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const through = async (data, stream) => new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(stream)).arrayBuffer());
export const zipped = (text) => through(new TextEncoder().encode(text), new CompressionStream('gzip'));
export const unzipped = async (data) => new TextDecoder().decode(await through(data, new DecompressionStream('gzip')));

export async function makeKeys() {
  const pair = await subtle.generateKey({ ...RSA, modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]) }, true, ['encrypt', 'decrypt']);
  return { publicKey: await subtle.exportKey('jwk', pair.publicKey), privateKey: await subtle.exportKey('jwk', pair.privateKey) };
}

export async function lock(text, publicKey) {
  const key = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt']), iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, key, await zipped(text)));
  const wrapped = new Uint8Array(await subtle.encrypt(RSA, await subtle.importKey('jwk', publicKey, RSA, false, ['encrypt']), await subtle.exportKey('raw', key)));
  return { version: 1, key: toText(wrapped), iv: toText(iv), data: toText(data) };
}

export async function unlock(box, privateKey) {
  const raw = await subtle.decrypt(RSA, await subtle.importKey('jwk', privateKey, RSA, false, ['decrypt']), toBytes(box.key));
  const key = await subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
  return unzipped(new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: toBytes(box.iv) }, key, toBytes(box.data))));
}
