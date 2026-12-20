const encode = new TextEncoder();
export type Box = {
  salt: Uint8Array<ArrayBuffer>;
  iv: Uint8Array<ArrayBuffer>;
  expires: number;
  data: ArrayBuffer;
};
async function key(password: string, salt: Box["salt"]) {
  const material = await crypto.subtle.importKey(
    "raw",
    encode.encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 600000, hash: "SHA-256" },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
function params(account: string, expires: number, iv: Box["iv"]) {
  return {
    name: "AES-GCM",
    iv,
    additionalData: encode.encode(
      JSON.stringify(["nuked-v1", account, expires]),
    ),
  };
}
export async function seal(
  account: string,
  password: string,
  value: unknown,
  expires: number,
) {
  if (password.length < 16) throw Error();
  const iv = crypto.getRandomValues(new Uint8Array(12)),
    salt = crypto.getRandomValues(new Uint8Array(16));
  const data = await crypto.subtle.encrypt(
    params(account, expires, iv),
    await key(password, salt),
    encode.encode(JSON.stringify(value)),
  );
  return { iv, salt, data, expires };
}
export async function openBox(account: string, password: string, box: Box) {
  if (!(box.expires > Date.now())) throw Error();
  const bytes = await crypto.subtle.decrypt(
    params(account, box.expires, box.iv),
    await key(password, box.salt),
    box.data,
  );
  return JSON.parse(new TextDecoder().decode(bytes));
}
