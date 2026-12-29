const prompts = require('prompts')
const { parseLinks } = require('./lib/links')
const settingsFile = require('./lib/settings')
const ytdlp = require('./lib/ytdlp')

const settings = settingsFile.load()

function explainError (message) {
  console.log(`\n${message}`)
  if (/log ?in|cookies|private|empty media response|rate-?limit/i.test(message)) {
    console.log('\nThis platform may want a logged in account. Open Settings and choose the browser where you are logged in.')
  }
}

async function confirm (message) {
  const { ok } = await prompts({ type: 'toggle', name: 'ok', message, initial: true, active: 'yes', inactive: 'no' })
  return Boolean(ok)
}

function toChoices (entries) {
  return entries.map(e => ({
    title: e.title || e.id,
    description: [e.channel || e.uploader, e.duration_string].filter(Boolean).join(' - '),
    value: e.url || e.webpage_url
  }))
}

// One after another, so the progress bars don't get mixed
async function downloadAll (urls) {
  const failed = []
  for (const [i, url] of urls.entries()) {
    console.log(`\n[${i + 1}/${urls.length}] ${url}`)
    if (!await ytdlp.download(url, settings)) failed.push(url)
  }

  console.log(`\n${urls.length - failed.length} of ${urls.length} downloaded in ${ytdlp.VIDEOS_DIR}`)
  if (failed.length) {
    console.log(`Failed:\n${failed.map(url => `  ${url}`).join('\n')}`)
    console.log('If the platform asks for an account, choose your browser in Settings.')
    process.exitCode = 1
  }
}

// Checks each link: single videos go straight, profiles and playlists ask which videos you want
async function downloadLinks (links) {
  const urls = []
  for (const link of links) {
    console.log(`Checking ${link}`)
    let info
    try {
      info = await ytdlp.getInfo(link, settings)
    } catch (error) {
      explainError(error.message)
      process.exitCode = 1
      continue
    }

    if (!info.entries) {
      console.log(`  ${new URL(link).hostname}: ${info.title}`)
      if (info.is_live) console.log('  This is live: it records until the stream ends or you press Ctrl+C')
      urls.push(link)
      continue
    }

    const choices = toChoices(info.entries).filter(c => c.value)
    if (!choices.length) {
      // Posts with several videos (e.g. Instagram) don't have a link for each one
      if (info.entries.length) urls.push(link)
      else console.log('  There are no videos in this link')
      continue
    }
    const { selected } = await prompts({
      type: 'multiselect',
      name: 'selected',
      message: `${info.title || link} (first ${choices.length} videos)`,
      choices,
      instructions: false,
      hint: '- Space to select, Return to submit'
    })
    urls.push(...(selected || []))
  }

  if (urls.length) await downloadAll(urls)
}

async function linkMenu () {
  const { text } = await prompts({
    type: 'text',
    name: 'text',
    message: 'Paste one or more links (Kick, Instagram, TikTok, YouTube, Twitch, X...)',
    validate: value => parseLinks(value).length ? true : 'Please paste a valid link'
  })
  if (text) await downloadLinks(parseLinks(text))
}

async function searchMenu (bulk) {
  const { search } = await prompts({
    type: 'text',
    name: 'search',
    message: 'Search on YouTube',
    validate: value => value.trim().length < 3 ? 'The search is too short, write at least 3 characters' : true
  })
  if (!search) return

  const choices = toChoices(await ytdlp.searchYoutube(search, settings))
  if (!choices.length) return console.log('No videos found')

  // If you don't want that video, you can choose another one
  while (true) {
    const { selected } = await prompts({
      type: bulk ? 'multiselect' : 'select',
      name: 'selected',
      message: bulk ? 'Choose the videos' : 'Choose the video',
      choices,
      instructions: false,
      hint: bulk ? '- Space to select, Return to submit' : '- Return to submit'
    })
    const urls = [selected].flat().filter(Boolean)
    if (!urls.length) return
    if (await confirm(`Are you sure you want to download ${urls.length} video(s)?`)) return downloadAll(urls)
  }
}

async function settingsMenu () {
  const select = (name, message, options) => ({
    type: 'select',
    name,
    message,
    choices: options.map(([title, value]) => ({ title, value })),
    initial: Math.max(0, options.findIndex(([, value]) => value === settings[name]))
  })

  const answers = await prompts([
    select('format', 'Download as', [['Video (mp4)', 'mp4'], ['Only audio (mp3)', 'mp3']]),
    select('quality', 'Maximum video quality', [['Best available', 'best'], ['1080p', '1080'], ['720p', '720'], ['480p', '480']]),
    select('cookiesFrom', 'Use the login of a browser? (for private or login-only videos)', [
      ['No', ''], ['Chrome', 'chrome'], ['Firefox', 'firefox'], ['Safari', 'safari'], ['Edge', 'edge'], ['Brave', 'brave']
    ])
  ])
  Object.assign(settings, answers)
  settingsFile.save(settings)
  console.log('Settings saved')
}

async function mainMenu () {
  while (true) {
    const { option } = await prompts({
      type: 'select',
      name: 'option',
      message: 'Choose an option',
      choices: [
        { title: 'Download from a link (any platform)', value: linkMenu },
        { title: 'Search a YouTube video and download', value: () => searchMenu(false) },
        { title: 'Search YouTube videos and download on bulk', value: () => searchMenu(true) },
        { title: 'Settings', value: settingsMenu },
        { title: 'Update yt-dlp (try this if a platform stops working)', value: ytdlp.install },
        { title: 'Exit', value: null }
      ]
    })
    if (typeof option !== 'function') return
    try {
      await option()
    } catch (error) {
      explainError(error.message)
    }
  }
}

async function main () {
  const args = process.argv.slice(2)
  await ytdlp.ensureInstalled()
  if (!args.length) {
    console.clear()
    return mainMenu()
  }

  const links = parseLinks(args.join(' '))
  if (!links.length) throw new Error('Usage: node . [link] [link] ...')
  await downloadLinks(links)
}

main().catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
