// Takes the links out of any text: one or many, split by spaces, commas or new lines
function parseLinks (text) {
  const links = []
  for (const part of text.split(/[\s,]+/).filter(Boolean)) {
    const candidate = /^https?:\/\//i.test(part) ? part : `https://${part}`
    if (!URL.canParse(candidate)) continue
    const { hostname, href } = new URL(candidate)
    if (hostname.includes('.') && !links.includes(href)) links.push(href)
  }
  return links
}

module.exports = { parseLinks }
