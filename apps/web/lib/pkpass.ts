import fs from "node:fs";
import path from "node:path";
import forge from "node-forge";

/**
 * Apple Wallet signing. Everything here stays on the server: the Pass Type ID
 * private key must never reach the browser.
 *
 * Wallet is "configured" only when all of these hold:
 *   APPLE_TEAM_ID          Apple Developer Team ID (matches the certificate's OU)
 *   APPLE_PASS_TYPE_ID     e.g. pass.com.example.layover (matches the certificate's CN)
 *   signing material, either
 *     APPLE_PASS_P12_BASE64 + APPLE_PASS_P12_PASSWORD   (the .cer exported from Keychain)
 *   or APPLE_PASS_CERT_PEM + APPLE_PASS_KEY_PEM [+ APPLE_PASS_KEY_PASSWORD]
 * and the bundled Apple WWDR G4 intermediate (override: APPLE_WWDR_CERT_PEM).
 *
 * PEM values may use literal "\n" in place of newlines, since most env UIs are
 * single-line.
 */

const APP_ROOT = process.cwd();
const ASSET_DIR = path.join(APP_ROOT, "wallet-assets");
const WWDR_PEM = path.join(APP_ROOT, "lib", "apple-wwdr-g4.pem");
const ASSET_FILES = ["icon.png", "icon@2x.png", "icon@3x.png", "logo.png", "logo@2x.png", "logo@3x.png"];

export interface WalletSigner {
  certPem: string;
  keyPem: string;
  chainPem: string[];
}

export interface WalletConfig {
  teamIdentifier: string;
  passTypeIdentifier: string;
  signer: WalletSigner;
  assets: Record<string, Uint8Array>;
}

export type WalletStatus =
  | { configured: true }
  | { configured: false; missing: string[]; detail?: string };

type Resolved = { config: WalletConfig | null; missing: string[]; detail?: string };

/** Read env lazily so a dev server picks up new values without a rebuild. */
function env(name: string): string | undefined {
  const v = process.env[name]?.trim();
  return v ? v.replace(/\\n/g, "\n") : undefined;
}

let cached: WalletConfig | null = null;

export function loadWallet(): WalletConfig | null {
  return resolve().config;
}

/** Names of missing env vars only - never their values, and never key material. */
export function walletStatus(): WalletStatus {
  const r = resolve();
  return r.config ? { configured: true } : { configured: false, missing: r.missing, detail: r.detail };
}

function resolve(): Resolved {
  if (cached) return { config: cached, missing: [] };

  const missing: string[] = [];
  const teamIdentifier = env("APPLE_TEAM_ID") ?? "";
  const passTypeIdentifier = env("APPLE_PASS_TYPE_ID") ?? "";
  if (!teamIdentifier) missing.push("APPLE_TEAM_ID");
  if (!passTypeIdentifier) missing.push("APPLE_PASS_TYPE_ID");
  if (missing.length) return { config: null, missing };

  const p12 = env("APPLE_PASS_P12_BASE64");
  const certPem = env("APPLE_PASS_CERT_PEM");
  const keyPem = env("APPLE_PASS_KEY_PEM");
  let signer: WalletSigner;
  try {
    if (p12) {
      signer = fromP12(p12, env("APPLE_PASS_P12_PASSWORD") ?? "");
    } else if (certPem && keyPem) {
      signer = { certPem, keyPem, chainPem: [] };
    } else {
      return {
        config: null,
        missing: [...missing, "APPLE_PASS_P12_BASE64 (or APPLE_PASS_CERT_PEM + APPLE_PASS_KEY_PEM)"],
      };
    }
    const chain = env("APPLE_WWDR_CERT_PEM") ?? fs.readFileSync(WWDR_PEM, "utf8");
    signer = { ...signer, chainPem: [...signer.chainPem, chain] };
    const parsed = parseSigner(signer, env("APPLE_PASS_KEY_PASSWORD"));
    const subject = parsed.certificate.subject;
    const certTeam = String(subject.getField("OU")?.value ?? "");
    const certName = String(subject.getField("CN")?.value ?? "").toLowerCase();
    if (certTeam && certTeam !== teamIdentifier) {
      return { config: null, missing: [], detail: "APPLE_TEAM_ID does not match the signing certificate's Team ID." };
    }
    if (certName && certName !== passTypeIdentifier.toLowerCase()) {
      return { config: null, missing: [], detail: "APPLE_PASS_TYPE_ID does not match the signing certificate's name." };
    }
    const assets: Record<string, Uint8Array> = {};
    for (const name of ASSET_FILES) assets[name] = new Uint8Array(fs.readFileSync(path.join(ASSET_DIR, name)));
    cached = { teamIdentifier, passTypeIdentifier, signer, assets };
    return { config: cached, missing: [] };
  } catch (err) {
    return {
      config: null,
      missing: [],
      detail: `Signing material could not be read: ${err instanceof Error ? err.message : "unknown error"}`,
    };
  }
}

function fromP12(base64: string, password: string): WalletSigner {
  const der = forge.util.decode64(base64.replace(/\s+/g, ""));
  const p12 = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(der), password);
  // PKCS#12 bag type OIDs. Keys arrive either as a plain keyBag or, almost
  // always (including Keychain Access exports), as an encrypted pkcs8ShroudedKeyBag.
  const KEY_BAGS = ["1.2.840.113549.1.12.10.1.1", "1.2.840.113549.1.12.10.1.2"];
  const CERT_BAG = "1.2.840.113549.1.12.10.1.3";
  const key = KEY_BAGS.flatMap((id) => p12.getBags({ bagType: id })[id] ?? []).find((b) => b.key)?.key;
  const cert = (p12.getBags({ bagType: CERT_BAG })[CERT_BAG] ?? []).find((b) => b.cert)?.cert;
  if (!key || !cert) throw new Error("the .p12 holds no private key or no certificate");
  return {
    certPem: forge.pki.certificateToPem(cert),
    keyPem: forge.pki.privateKeyToPem(key),
    chainPem: [],
  };
}

function parseSigner(s: WalletSigner, password?: string) {
  const certificate = forge.pki.certificateFromPem(s.certPem);
  let key: forge.pki.rsa.PrivateKey | null = null;
  try {
    key = forge.pki.privateKeyFromPem(s.keyPem);
  } catch {
    key = forge.pki.decryptRsaPrivateKey(s.keyPem, password ?? "");
  }
  if (!key) throw new Error("the private key could not be read (wrong APPLE_PASS_KEY_PASSWORD?)");
  for (const pem of s.chainPem) forge.pki.certificateFromPem(pem); // fail early on a bad bundle
  return { certificate, key };
}

function toBytes(buffer: forge.util.ByteStringBuffer): Uint8Array {
  const hex = buffer.toHex();
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

/**
 * PKCS#7 detached signature over manifest.json, as Apple's Wallet requires:
 * SHA-1 digest, signed attributes (content type, message digest, signing time),
 * signer certificate plus the WWDR intermediate embedded. The message digest
 * is computed by forge from `manifest` because no value is supplied for it.
 */
export function signManifest(manifest: Uint8Array, signer: WalletSigner): Uint8Array {
  const content = forge.util.createBuffer();
  for (const b of manifest) content.putByte(b);
  const { certificate, key } = parseSigner(signer);

  const p7 = forge.pkcs7.createSignedData();
  p7.content = content;
  p7.addCertificate(certificate);
  for (const pem of signer.chainPem) p7.addCertificate(pem);
  p7.addSigner({
    key,
    certificate,
    // SHA-1 is mandated here by Apple's pass format, not chosen for security
    digestAlgorithm: forge.pki.oids.sha1,
    // In DER order for a SET OF (sorted by encoding), matching what OpenSSL emits
    authenticatedAttributes: [
      { type: forge.pki.oids.contentType, value: forge.pki.oids.data },
      { type: forge.pki.oids.signingTime },
      { type: forge.pki.oids.messageDigest },
    ],
  });
  p7.sign({ detached: true });
  return toBytes(forge.asn1.toDer(p7.toAsn1()));
}
