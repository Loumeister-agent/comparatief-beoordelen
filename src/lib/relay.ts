// Het doorgeefpunt (doorgeef/README.md): versleutelen in de browser, versturen en ophalen. Weet niets van opdrachten.

/** Leeg: er is geen doorgeefpunt en delen gaat met een bestand */
export const RELAY_URL: string = import.meta.env.VITE_RELAY_URL ?? "";

const CHUNK = 1024 * 1024;
/** Gelijk aan GRENS.doos in doorgeef/worker.js */
const MAX_SEALED = 40 * 1024 * 1024;
const MAX_UNPACKED = 120 * 1024 * 1024;

/** status 0: geen verbinding */
export class RelayError extends Error {
  constructor(public status: number) { super(`Doorgeefpunt: ${status}`); }
}

const encoder = new TextEncoder();
export const toBase64Url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromBase64Url = (value: string) => Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
export const randomCode = (bytes: number) => toBase64Url(crypto.getRandomValues(new Uint8Array(bytes)));

export async function sha256(value: string) {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
  return [...hash].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Alles volgt uit het geheim in de link; de dienst krijgt alleen het adres en het leesbewijs */
async function keysFrom(secret: string) {
  const base = await crypto.subtle.importKey("raw", fromBase64Url(secret), "HKDF", false, ["deriveBits", "deriveKey"]);
  const from = (label: string) => ({ name: "HKDF", hash: "SHA-256", salt: new Uint8Array(), info: encoder.encode(`vergelijken/1/${label}`) });
  const bits = async (label: string, bytes: number) => toBase64Url(new Uint8Array(await crypto.subtle.deriveBits(from(label), base, bytes * 8)));
  const key = (label: string) => crypto.subtle.deriveKey(from(label), base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  return { address: await bits("adres", 16), read: await bits("lezen", 32), content: await key("teksten"), answers: await key("antwoorden") };
}

async function seal(key: CryptoKey, bytes: Uint8Array, place: string): Promise<Uint8Array> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: encoder.encode(place) }, key, bytes));
  const all = new Uint8Array(iv.length + sealed.length);
  all.set(iv);
  all.set(sealed, iv.length);
  return all;
}

/** Mislukt als het stuk is veranderd of op een andere plek hoort */
const open = async (key: CryptoKey, sealed: Uint8Array, place: string) =>
  new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: sealed.slice(0, 12), additionalData: encoder.encode(place) }, key, sealed.slice(12)));

async function pack(value: unknown) {
  const stream = new Response(JSON.stringify(value)).body!.pipeThrough(new CompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Stopt op tijd: een klein pakket kan uitgepakt enorm zijn */
async function unpack(bytes: Uint8Array): Promise<unknown> {
  const reader = new Response(bytes).body!.pipeThrough(new DecompressionStream("gzip")).pipeThrough(new TextDecoderStream()).getReader();
  const parts: string[] = [];
  for (let size = 0, next = await reader.read(); !next.done; next = await reader.read()) {
    size += next.value.length;
    if (size > MAX_UNPACKED) { void reader.cancel(); throw new Error("Te groot"); }
    parts.push(next.value);
  }
  return JSON.parse(parts.join(""));
}

async function call(method: string, path: string, proof?: string, body?: BodyInit) {
  const request = () => fetch(`${RELAY_URL}/v1/${path}`, {
    method, body, headers: proof ? { Authorization: `Bearer ${proof}` } : undefined, referrerPolicy: "no-referrer", signal: AbortSignal.timeout(60_000),
  }).catch(() => { throw new RelayError(0); });
  let response = await request().catch(() => request()); // één hapering van het netwerk; elk verzoek mag dubbel
  if (response.status >= 500 && response.status !== 507) response = await request();
  if (!response.ok) throw new RelayError(response.status);
  return response;
}
const bytesOf = async (response: Response) => new Uint8Array(await response.arrayBuffer());

const contentPlace = (address: string, i: number, total: number) => `teksten/${address}/${i}/${total}`;
const answerPlace = (address: string, slot: string, version: number) => `antwoord/${address}/${slot}/${version}`;

export interface Box { secret: string; owner: string }

export const newBox = (): Box => ({ secret: randomCode(32), owner: randomCode(32) });

/** Zet de inhoud neer en geeft de vervaldatum. 413: te groot, 507: het doorgeefpunt is vol. */
export async function putContent({ secret, owner }: Box, value: unknown, onProgress: (part: number) => void): Promise<number> {
  const packed = await pack(value);
  const total = Math.ceil(packed.length / CHUNK);
  const bytes = packed.length + total * 28;
  if (bytes > MAX_SEALED) throw new RelayError(413);
  const { address, read, content } = await keysFrom(secret);
  await call("POST", address, undefined, JSON.stringify({ stukken: total, bytes, lezen: await sha256(read), beheer: await sha256(owner) }));
  let expires = 0;
  for (let i = 0; i < total; i++) {
    const sealed = await seal(content, packed.subarray(i * CHUNK, (i + 1) * CHUNK), contentPlace(address, i, total));
    expires = (await (await call("PUT", `${address}/stuk/${i}`, owner, sealed)).json()).vervalt;
    onProgress((i + 1) / total);
  }
  return expires;
}

export async function getContent(secret: string, onProgress: (part: number) => void): Promise<unknown> {
  const { address, read, content } = await keysFrom(secret);
  const { stukken: total } = await (await call("GET", address, read)).json();
  if (!(total >= 1 && total * CHUNK <= MAX_SEALED + CHUNK)) throw new Error("Ongeldig aantal stukken");
  const parts: Uint8Array[] = [];
  for (let i = 0; i < total; i++) {
    parts.push(await open(content, await bytesOf(await call("GET", `${address}/stuk/${i}`, read)), contentPlace(address, i, total)));
    onProgress((i + 1) / total);
  }
  const packed = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  let at = 0;
  for (const part of parts) { packed.set(part, at); at += part.length; }
  return unpack(packed);
}

/** 409: er staat al een latere versie */
export async function putAnswer(secret: string, slot: string, version: number, value: unknown) {
  const { address, read, answers } = await keysFrom(secret);
  await call("PUT", `${address}/antwoord/${slot}?versie=${version}`, read, await seal(answers, await pack(value), answerPlace(address, slot, version)));
}

export async function listAnswers({ secret, owner }: Box): Promise<{ vak: string; versie: number }[]> {
  return (await call("GET", `${(await keysFrom(secret)).address}/antwoorden`, owner)).json();
}

/** De versie is meegetekend: het doorgeefpunt kan geen oud antwoord voor nieuw laten doorgaan */
export async function getAnswer({ secret, owner }: Box, slot: string, version: number): Promise<unknown> {
  const { address, answers } = await keysFrom(secret);
  return unpack(await open(answers, await bytesOf(await call("GET", `${address}/antwoord/${slot}`, owner)), answerPlace(address, slot, version)));
}

export async function removeBox({ secret, owner }: Box) {
  await call("DELETE", (await keysFrom(secret)).address, owner)
    .catch((error) => { if (!(error instanceof RelayError && error.status === 404)) throw error; }); // al weg
}
