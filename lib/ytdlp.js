const fs = require('fs');
const os = require('os');
const path = require('path');
const axios = require('axios');
const { execFile } = require('child_process');

const BIN_DIR = path.join(os.tmpdir(), 'knightbot-ytdlp');
const BIN_PATH = process.env.YT_DLP_PATH || path.join(BIN_DIR, 'yt-dlp');
const BIN_URL = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux';

let ensuring = null;

async function ensureBinary() {
  if (fs.existsSync(BIN_PATH)) return BIN_PATH;
  if (process.env.YT_DLP_PATH) throw new Error('YT_DLP_PATH does not exist');
  if (!ensuring) {
    ensuring = (async () => {
      fs.mkdirSync(BIN_DIR, { recursive: true });
      const res = await axios.get(BIN_URL, { responseType: 'arraybuffer', timeout: 120000, maxRedirects: 5 });
      const tmp = `${BIN_PATH}.part`;
      fs.writeFileSync(tmp, Buffer.from(res.data), { mode: 0o755 });
      fs.renameSync(tmp, BIN_PATH);
      return BIN_PATH;
    })().finally(() => { ensuring = null; });
  }
  return ensuring;
}

// Downloads best audio for a YouTube URL and returns an MP3 buffer.
async function ytdlpSongDownload(url) {
  const bin = await ensureBinary();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'song-'));
  const out = path.join(dir, 'audio.%(ext)s');
  try {
    await new Promise((resolve, reject) => {
      execFile(
        bin,
        ['-f', 'bestaudio', '-x', '--audio-format', 'mp3', '--no-playlist', '--no-warnings',
         '--max-filesize', '60M', '-o', out, url],
        { timeout: 180000 },
        (err, _o, stderr) => (err ? reject(new Error((stderr || err.message).trim().split('\n').pop())) : resolve())
      );
    });
    const file = fs.readdirSync(dir).find((f) => f.endsWith('.mp3'));
    if (!file) throw new Error('yt-dlp produced no mp3');
    return fs.readFileSync(path.join(dir, file));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

module.exports = { ytdlpSongDownload };
