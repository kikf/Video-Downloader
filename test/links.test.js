const test = require('node:test')
const assert = require('node:assert')
const { parseLinks } = require('../lib/links')
const { downloadArgs } = require('../lib/ytdlp')

test('reads several links with any separator and removes repeated ones', () => {
  assert.deepStrictEqual(
    parseLinks('https://kick.com/a/clips/clip_1, tiktok.com/@a/video/1\nhttps://kick.com/a/clips/clip_1'),
    ['https://kick.com/a/clips/clip_1', 'https://tiktok.com/@a/video/1']
  )
})

test('ignores text that is not a link', () => {
  assert.deepStrictEqual(parseLinks('hello --exec world'), [])
})

test('the url always goes after "--"', () => {
  const args = downloadArgs('https://x.com/a', { format: 'mp3', quality: 'best', cookiesFrom: '' })
  assert.deepStrictEqual(args.slice(-2), ['--', 'https://x.com/a'])
  assert.ok(args.includes('--extract-audio'))
})

test('kick clips are read from their page, in both link formats', () => {
  const settings = { format: 'mp4', quality: '1080', cookiesFrom: '' }
  for (const link of ['https://kick.com/xqc/clips/clip_01ABC', 'https://kick.com/xqc?clip=clip_01ABC']) {
    const args = downloadArgs(link, settings)
    assert.strictEqual(args.at(-1), 'https://kick.com/xqc/clips/clip_01ABC')
    assert.ok(args.includes('--force-generic-extractor'))
  }
  assert.ok(!downloadArgs('https://kick.com/xqc/videos/123', settings).includes('--force-generic-extractor'))
})
