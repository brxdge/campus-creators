// Keeps the password staff sent a brand, so they can send it again. It is encrypted (AES-256-GCM)
// with a key made from SESSION_SECRET, which lives in the server's variables and never in the
// database: a copy of workspace.db on its own does not give the passwords away. Without
// SESSION_SECRET nothing is kept, and if it changes, passwords kept before can't be shown any more.
const crypto = require('crypto');

module.exports = function vault(secret) {
  const key = secret ? Buffer.from(crypto.hkdfSync('sha256', String(secret), '', 'cc-brand-passwords', 32)) : null;
  return {
    enabled: !!key,
    // `owner` ties it to one login, so it can't be copied onto another one
    seal(text, owner) {
      if (!key) return '';
      const iv = crypto.randomBytes(12);
      const c = crypto.createCipheriv('aes-256-gcm', key, iv).setAAD(Buffer.from(String(owner)));
      const body = Buffer.concat([c.update(String(text), 'utf8'), c.final()]);
      return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64');
    },
    open(sealed, owner) {
      if (!key || !sealed) return null;
      try {
        const b = Buffer.from(sealed, 'base64');
        const d = crypto.createDecipheriv('aes-256-gcm', key, b.subarray(0, 12), { authTagLength: 16 }).setAAD(Buffer.from(String(owner)));
        d.setAuthTag(b.subarray(12, 28));
        return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
      } catch (e) { return null; } // made with another SESSION_SECRET
    },
  };
};
