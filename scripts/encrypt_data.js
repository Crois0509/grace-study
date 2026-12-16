#!/usr/bin/env node
/**
 * data_src/*.json 파일을 AES-256-GCM으로 암호화해 data/*.json 으로 저장하는 도구
 * 사용법:
 *   STUDY_PASSWORD="비밀번호" node scripts/encrypt_data.js
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const ROOT = path.resolve(__dirname, "..");
const SRC_DIR = path.join(ROOT, "data_src");
const OUT_DIR = path.join(ROOT, "data");
const PBKDF2_ITERATIONS = 150000;

const password = process.env.STUDY_PASSWORD;
if (!password || password.length < 8) {
  console.error('사용법: STUDY_PASSWORD="비밀번호" node scripts/encrypt_data.js');
  process.exit(1);
}

// app.js에 들어있는 고정 Salt를 사용하거나 새로 생성
const saltFile = path.join(SRC_DIR, ".auth_salt");
let saltBuf;
if (process.env.AUTH_SALT) {
  saltBuf = Buffer.from(process.env.AUTH_SALT, "base64");
} else if (fs.existsSync(saltFile)) {
  saltBuf = Buffer.from(fs.readFileSync(saltFile, "utf8").trim(), "base64");
} else {
  saltBuf = crypto.randomBytes(16);
  fs.mkdirSync(SRC_DIR, { recursive: true });
  fs.writeFileSync(saltFile, saltBuf.toString("base64") + "\n", "utf8");
}

const key = crypto.pbkdf2Sync(password, saltBuf, PBKDF2_ITERATIONS, 32, "sha256");
const keyHash = crypto.createHash("sha256").update(key).digest("hex");

fs.mkdirSync(OUT_DIR, { recursive: true });
const files = fs
  .readdirSync(SRC_DIR)
  .filter((f) => f.endsWith(".json") && f !== "packs.json")
  .sort();

for (const file of files) {
  const plaintext = fs.readFileSync(path.join(SRC_DIR, file), "utf8");
  // JSON 문법 검증
  JSON.parse(plaintext);

  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  // Web Crypto API AES-GCM은 ciphertext 뒤에 16바이트 authTag가 붙은 형태를 기대함
  const combined = Buffer.concat([encrypted, authTag]);

  const envelope = {
    encrypted: true,
    v: 1,
    iv: iv.toString("base64"),
    data: combined.toString("base64")
  };
  fs.writeFileSync(path.join(OUT_DIR, file), JSON.stringify(envelope, null, 2) + "\n", "utf8");
}

console.log(
  JSON.stringify({
    encryptedCount: files.length,
    authSaltBase64: saltBuf.toString("base64"),
    authKeyHashHex: keyHash
  })
);
