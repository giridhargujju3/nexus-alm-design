import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto"

function encryptionKey() {
  const value = process.env.SDLM_ENCRYPTION_KEY ?? ""
  if (!/^[a-f\d]{64}$/i.test(value)) {
    throw new Error("SDLM_ENCRYPTION_KEY must be a 32-byte hex key.")
  }
  return Buffer.from(value, "hex")
}

export function encryptCredential(value: string) {
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv)
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()])
  return { ciphertext: ciphertext.toString("hex"), iv: iv.toString("hex"), tag: cipher.getAuthTag().toString("hex") }
}

export function decryptCredential(value: { ciphertext: string; iv: string; tag: string }) {
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(value.iv, "hex"))
  decipher.setAuthTag(Buffer.from(value.tag, "hex"))
  return Buffer.concat([decipher.update(Buffer.from(value.ciphertext, "hex")), decipher.final()]).toString("utf8")
}
