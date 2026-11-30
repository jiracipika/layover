import { createHash } from "node:crypto";
import { crc32 } from "node:zlib";
import { describe, expect, it } from "vitest";
import { base64UrlDecode, base64UrlEncode, buildZip, sha1, utf8Encode } from "../src/bytes";

describe("sha1", () => {
  it("matches published test vectors", () => {
    expect(sha1(utf8Encode(""))).toBe("da39a3ee5e6b4b0d3255bfef95601890afd80709");
    expect(sha1(utf8Encode("abc"))).toBe("a9993e364706816aba3e25717850c26c9cd0d89d");
    expect(sha1(utf8Encode("The quick brown fox jumps over the lazy dog"))).toBe("2fd4e1c67a2d28fced849ee1bb76e7391b93eb12");
  });

  it("handles every padding edge around the 64-byte block boundary", () => {
    // node:crypto as the oracle for 0..130 byte inputs
    for (let n = 0; n <= 130; n++) {
      const input = "a".repeat(n);
      expect(sha1(utf8Encode(input))).toBe(createHash("sha1").update(input).digest("hex"));
    }
  });
});

describe("base64url", () => {
  it("round-trips bytes of every length mod 3", () => {
    for (let n = 0; n < 40; n++) {
      const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 37 + 11) & 0xff);
      const enc = base64UrlEncode(bytes);
      expect(enc).toMatch(/^[A-Za-z0-9_-]*$/);
      expect(Array.from(base64UrlDecode(enc)!)).toEqual(Array.from(bytes));
    }
    expect(Buffer.from(base64UrlEncode(utf8Encode("hello world")), "base64url").toString()).toBe("hello world");
  });

  it("rejects anything outside the alphabet", () => {
    expect(base64UrlDecode("ab=c")).toBeNull();
    expect(base64UrlDecode("a")).toBeNull();
    expect(base64UrlDecode("abcd ")).toBeNull();
  });
});

describe("buildZip", () => {
  it("produces a readable stored ZIP with correct CRCs", () => {
    const zip = buildZip([
      { name: "pass.json", data: utf8Encode('{"a":1}') },
      { name: "icon.png", data: Uint8Array.from([0, 1, 2, 255, 254]) },
    ]);
    expect(zip[0]).toBe(0x50);
    expect(zip[1]).toBe(0x4b);
    // End of central directory signature sits in the last 22 bytes
    const eocd = zip.length - 22;
    expect(zip[eocd]).toBe(0x50);
    expect(zip[eocd + 1]).toBe(0x4b);
    expect(zip[eocd + 2]).toBe(0x05);
    expect(zip[eocd + 3]).toBe(0x06);
    expect(zip[eocd + 10]).toBe(2); // two entries

    // Local file header for the first entry: name at offset 30, data after
    const nameLen = zip[26]! | (zip[27]! << 8);
    const dataStart = 30 + nameLen;
    expect(new TextDecoder().decode(zip.slice(30, dataStart))).toBe("pass.json");
    const payload = zip.slice(dataStart, dataStart + 7);
    const crcView = new DataView(zip.buffer, zip.byteOffset + 14, 4);
    expect(crcView.getUint32(0, true)).toBe(crc32(payload));
  });

  it("is deterministic", () => {
    const mk = () => buildZip([{ name: "a", data: utf8Encode("x") }]);
    expect(mk()).toEqual(mk());
  });
});
