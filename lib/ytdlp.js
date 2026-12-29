const { execFileSync, spawn } = require('node:child_process')
const { createHash } = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.join(__dirname, '..')
const BIN_DIR = path.join(ROOT, 'bin')
const VIDEOS_DIR = path.join(ROOT, 'videos')
const RELEASE = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download'

// The standalone builds are used instead of the plain "yt-dlp" file because they
// don't need Python and can imitate a real browser, which Kick and TikTok require.
// On macOS and Windows the zipped build starts in under a second, the single file takes about ten.
const ASSETS = {
  'darwin-arm64': ['yt-dlp_macos.zip', 'yt-dlp_macos'],
  'darwin-x64': ['yt-dlp_macos.zip', 'yt-dlp_macos'],
  'linux-x64': ['yt-dlp_linux', 'yt-dlp_linux'],
  'linux-arm64': ['yt-dlp_linux_aarch64', 'yt-dlp_linux_aarch64'],
  'win32-x64': ['yt-dlp_win.zip', 'yt-dlp.exe'],
  'win32-arm64': ['yt-dlp_win_arm64.zip', 'yt-dlp_arm64.exe']
}

const [ASSET, EXECUTABLE] = ASSETS[`${process.platform}-${process.arch}`] || []
const APP_DIR = path.join(BIN_DIR, 'app')
const BIN_PATH = path.join(APP_DIR, EXECUTABLE || 'yt-dlp')

async function get (file) {
  const response = await fetch(`${RELEASE}/${file}`)
  if (!response.ok) throw new Error(`Could not download ${file} (HTTP ${response.status})`)
  return Buffer.from(await response.arrayBuffer())
}

async function install () {
  if (!ASSET) throw new Error(`There is no yt-dlp build for ${process.platform}-${process.arch}`)

  console.log('Downloading the latest yt-dlp, this can take a moment...')
  const [binary, sums] = await Promise.all([get(ASSET), get('SHA2-256SUMS')])
  const line = sums.toString().split('\n').find(l => l.trim().split(/\s+/)[1] === ASSET)
  const hash = createHash('sha256').update(binary).digest('hex')
  if (!line || line.trim().split(/\s+/)[0] !== hash) throw new Error('The yt-dlp download is corrupted, try again')

  // Prepare it in another folder so an interrupted install never leaves a broken one
  const temp = path.join(BIN_DIR, 'new')
  fs.rmSync(temp, { recursive: true, force: true })
  fs.mkdirSync(temp, { recursive: true })
  if (ASSET.endsWith('.zip')) {
    const zip = path.join(BIN_DIR, ASSET)
    fs.writeFileSync(zip, binary)
    // The tar that comes with macOS and Windows also opens zip files
    const tar = process.platform === 'win32' ? path.join(process.env.SystemRoot, 'System32', 'tar.exe') : '/usr/bin/tar'
    execFileSync(tar, ['-xf', zip, '-C', temp])
    fs.rmSync(zip)
  } else {
    fs.writeFileSync(path.join(temp, EXECUTABLE), binary)
  }
  fs.chmodSync(path.join(temp, EXECUTABLE), 0o755)
  fs.rmSync(APP_DIR, { recursive: true, force: true })
  fs.renameSync(temp, APP_DIR)
  console.log('yt-dlp is ready')
}

async function ensureInstalled () {
  if (!fs.existsSync(BIN_PATH)) await install()
}

// Kick's clip API, the one yt-dlp asks, answers "Clip not found" for recent clips.
// The page of the clip does have the video, so yt-dlp reads it from there.
function resolveLink (url) {
  const clip = url.match(/^https?:\/\/(?:www\.)?kick\.com\/([\w-]+)(?:\/clips\/|\/?\?(?:[^#]+&)?clip=)(clip_[\w-]+)/i)
  if (!clip) return { url, extraArgs: [] }
  return {
    url: `https://kick.com/${clip[1]}/clips/${clip[2]}`,
    extraArgs: ['--force-generic-extractor', '--extractor-args', 'generic:impersonate']
  }
}

function commonArgs (settings) {
  const args = ['--ignore-config', '--js-runtimes', `node:${process.execPath}`]
  if (settings.cookiesFrom) args.push('--cookies-from-browser', settings.cookiesFrom)
  return args
}

function downloadArgs (link, settings) {
  const { url, extraArgs } = resolveLink(link)
  const args = [
    ...commonArgs(settings),
    ...extraArgs,
    '--no-playlist',
    '--paths', VIDEOS_DIR,
    // The id avoids overwriting: many TikTok/Instagram posts share the same title
    '--output', '%(title).100B [%(id)s].%(ext)s'
  ]

  if (settings.format === 'mp3') {
    args.push('--format', 'ba/b', '--extract-audio', '--audio-format', 'mp3')
  } else {
    const res = settings.quality === 'best' ? 'res' : `res:${settings.quality}`
    // Prefer h264 + aac in mp4, which opens in almost any player
    args.push('--format-sort', `${res},vcodec:h264,acodec:aac`, '--merge-output-format', 'mp4', '--remux-video', 'mp4')
  }

  // "--" so that nothing the user types can be read as an option
  return [...args, '--', url]
}

// Runs yt-dlp and returns its JSON output
function readJson (args) {
  return new Promise((resolve, reject) => {
    const child = spawn(BIN_PATH, args)
    let out = ''
    let err = ''
    child.stdout.setEncoding('utf8').on('data', chunk => { out += chunk })
    child.stderr.setEncoding('utf8').on('data', chunk => { err += chunk })
    child.on('error', reject)
    child.on('close', () => {
      let data = null
      try { data = JSON.parse(out) } catch {}
      if (data) return resolve(data)
      const message = err.split('\n').filter(l => l.startsWith('ERROR:')).join('\n')
      reject(new Error(message || err.trim() || 'yt-dlp returned nothing'))
    })
  })
}

// Info about a link without downloading it. Profiles and playlists come back with `entries`.
function getInfo (link, settings) {
  const { url, extraArgs } = resolveLink(link)
  return readJson([...commonArgs(settings), ...extraArgs, '--no-playlist', '--flat-playlist', '--playlist-end', '50', '--no-warnings', '-J', '--', url])
}

async function searchYoutube (query, settings) {
  const res = await getInfo(`ytsearch20:${query}`, settings)
  return res.entries || []
}

// Shows yt-dlp's own progress bar. Resolves to true if it finished without errors.
function download (url, settings) {
  return new Promise((resolve, reject) => {
    const child = spawn(BIN_PATH, downloadArgs(url, settings), { stdio: 'inherit' })
    // Ctrl+C goes to yt-dlp too: let it close the file (e.g. a live stream) before we exit
    const wait = () => {}
    process.on('SIGINT', wait)
    child.on('error', reject)
    child.on('close', code => {
      process.off('SIGINT', wait)
      resolve(code === 0)
    })
  })
}

module.exports = { VIDEOS_DIR, install, ensureInstalled, getInfo, searchYoutube, download, downloadArgs }
