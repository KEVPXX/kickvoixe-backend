const crypto = require('crypto');

const ALGORITHM = 'aes-256-gcm';
const KEY_LENGTH = 32;
const IV_LENGTH = 16;
const SALT_LENGTH = 64;
const TAG_LENGTH = 16;
const PBKDF2_ITERATIONS = 100000;

/**
 * Deriva una key segura del JWT_SECRET usando PBKDF2
 */
const getKey = (salt) => {
  return crypto.pbkdf2Sync(
    process.env.JWT_SECRET,
    salt,
    PBKDF2_ITERATIONS,
    KEY_LENGTH,
    'sha512'
  );
};

/**
 * Encripta un string usando AES-256-GCM
 * Retorna: salt + iv + tag + ciphertext (en base64)
 */
const encrypt = (text) => {
  if (!text) return null;

  const salt = crypto.randomBytes(SALT_LENGTH);
  const iv = crypto.randomBytes(IV_LENGTH);
  const key = getKey(salt);

  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([
    cipher.update(text, 'utf8'),
    cipher.final()
  ]);

  const tag = cipher.getAuthTag();

  return Buffer.concat([salt, iv, tag, encrypted]).toString('base64');
};

/**
 * Desencripta un string encriptado con encrypt()
 */
const decrypt = (encryptedText) => {
  if (!encryptedText) return null;

  try {
    const buffer = Buffer.from(encryptedText, 'base64');

    const salt = buffer.subarray(0, SALT_LENGTH);
    const iv = buffer.subarray(SALT_LENGTH, SALT_LENGTH + IV_LENGTH);
    const tag = buffer.subarray(
      SALT_LENGTH + IV_LENGTH,
      SALT_LENGTH + IV_LENGTH + TAG_LENGTH
    );
    const encrypted = buffer.subarray(SALT_LENGTH + IV_LENGTH + TAG_LENGTH);

    const key = getKey(salt);
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(tag);

    return Buffer.concat([
      decipher.update(encrypted),
      decipher.final()
    ]).toString('utf8');
  } catch (err) {
    throw new Error('Decryption failed');
  }
};

/**
 * Genera un hash SHA-256 (one-way)
 */
const hash = (text) => {
  return crypto.createHash('sha256').update(text).digest('hex');
};

/**
 * Genera string aleatorio (para tokens, códigos, etc)
 */
const randomString = (length = 32) => {
  return crypto.randomBytes(length).toString('hex');
};

/**
 * Genera código PKCE para OAuth
 */
const generatePKCE = () => {
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto
    .createHash('sha256')
    .update(codeVerifier)
    .digest('base64url');

  return { codeVerifier, codeChallenge };
};

module.exports = {
  encrypt,
  decrypt,
  hash,
  randomString,
  generatePKCE
};
