const fs = require('node:fs')
const path = require('node:path')

const FILE = path.join(__dirname, '..', 'settings.json')
const DEFAULTS = { format: 'mp4', quality: '1080', cookiesFrom: '' }

function load () {
  try {
    return { ...DEFAULTS, ...JSON.parse(fs.readFileSync(FILE, 'utf8')) }
  } catch {
    return { ...DEFAULTS }
  }
}

function save (settings) {
  fs.writeFileSync(FILE, JSON.stringify(settings, null, 2) + '\n')
}

module.exports = { load, save }
