// Private content files: images and videos that creators upload for a campaign.
// They live in DATA_DIR/content (not in the public /media folder) and are only
// ever served through an authorised route in content.js.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');

const STORED = /^[a-f0-9]{24}\.(jpg|png|webp|mp4|mov|webm)$/;
const TYPES = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm' };
const ALLOWED_EXT = ['jpg', 'jpeg', 'png', 'webp', 'mp4', 'mov', 'webm'];

// Look at the file's real bytes, not its name or mimetype, so a renamed script can never be stored as content.
function sniff(fullPath) {
  const buf = Buffer.alloc(16);
  let fd;
  try { fd = fs.openSync(fullPath, 'r'); fs.readSync(fd, buf, 0, 16, 0); }
  catch (e) { return null; } finally { if (fd !== undefined) fs.closeSync(fd); }
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: 'jpg', kind: 'photo' };
  if (buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { ext: 'png', kind: 'photo' };
  if (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return { ext: 'webp', kind: 'photo' };
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return { ext: 'webm', kind: 'video' };
  const box = buf.toString('latin1', 4, 8);
  if (box === 'ftyp') return { ext: buf.toString('latin1', 8, 12) === 'qt  ' ? 'mov' : 'mp4', kind: 'video' };
  if (['moov', 'mdat', 'wide', 'free', 'skip'].includes(box)) return { ext: 'mov', kind: 'video' };
  return null;
}

module.exports = function files(dataDir, maxMb) {
  const dir = path.join(dataDir, 'content');
  fs.mkdirSync(dir, { recursive: true });
  const upload = multer({
    storage: multer.diskStorage({
      destination: (req, file, cb) => cb(null, dir),
      filename: (req, file, cb) => cb(null, crypto.randomBytes(12).toString('hex') + '.upload'),   // never trust the uploaded name
    }),
    limits: { fileSize: maxMb * 1024 * 1024, files: 1, fields: 10, fieldSize: 4096 },
    fileFilter: (req, file, cb) => {
      const ext = String(file.originalname || '').split('.').pop().toLowerCase();
      if (!/^(image|video)\//.test(file.mimetype) && !ALLOWED_EXT.includes(ext)) return cb(new Error('TYPE'));
      cb(null, true);
    },
  });
  const remove = (name) => { if (STORED.test(String(name))) fs.unlink(path.join(dir, name), () => {}); };

  // Run the upload, check the real contents, and give the file its final name.
  // Calls back with (errorMessage | null, { file, original, kind, bytes, fields }).
  function receive(req, res, done) {
    upload.single('file')(req, res, (err) => {
      const f = req.file;
      const discard = () => { if (f) fs.unlink(f.path, () => {}); };
      if (err) {
        discard();
        if (err.code === 'LIMIT_FILE_SIZE') return done(`That file is over ${maxMb} MB. Compress it or send a shorter cut.`);
        if (err.message === 'TYPE') return done('Upload a JPG, PNG, WEBP, MP4, MOV or WEBM file.');
        return done('The upload failed. Check your connection and try again.');
      }
      if (!f) return done('Choose a file to upload.');
      const real = sniff(f.path);
      if (!real) { discard(); return done('That file isn’t a real image or video.'); }
      const name = path.basename(f.filename, '.upload') + '.' + real.ext;
      try { fs.renameSync(f.path, path.join(dir, name)); }
      catch (e) { discard(); return done('Could not save that file. Try again.'); }
      done(null, { file: name, original: String(f.originalname || '').slice(0, 120), kind: real.kind, bytes: f.size, fields: req.body || {} });
    });
  }
  return { dir, receive, remove, stored: (n) => STORED.test(String(n)), typeOf: (n) => TYPES[String(n).split('.').pop()] || 'application/octet-stream' };
};
