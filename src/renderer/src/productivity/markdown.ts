import DOMPurify from 'dompurify'
import { Marked } from 'marked'

const parser = new Marked({
  gfm: true, async: false,
  renderer: {
    html: () => '',
    image: () => '',
    checkbox: ({ checked }) => checked ? '☑ ' : '☐ '
  }
})

export function renderNote(body: string) {
  const html = parser.parse(body, { async: false })
  const fragment = DOMPurify.sanitize(html, {
    RETURN_DOM_FRAGMENT: true,
    ALLOWED_TAGS: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'strong', 'em', 'del', 'p', 'hr',
      'ol', 'ul', 'li', 'table', 'thead', 'tbody', 'tr', 'td', 'th', 'br', 'a', 'code', 'pre', 'blockquote'],
    ALLOWED_ATTR: ['href'], ALLOW_DATA_ATTR: false, ALLOW_ARIA_ATTR: false,
    ALLOWED_URI_REGEXP: /^https?:\/\//i
  })
  if (!fragment) throw new Error('Could not sanitize Markdown')
  for (const link of fragment.querySelectorAll('a')) {
    if (!link.hasAttribute('href') || !URL.canParse(link.href)) link.replaceWith(...link.childNodes)
    else link.title = 'Copy link · ' + link.href
  }
  const root = document.createElement('div')
  root.append(fragment)
  return root
}

export function plainText(body: string) {
  const root = renderNote(body)
  for (const a of root.querySelectorAll('a')) a.append(' (' + a.href + ')')
  for (const cell of root.querySelectorAll('td,th')) cell.append('\t')
  for (const li of root.querySelectorAll('li')) li.prepend('• ')
  for (const node of root.querySelectorAll('br,p,li,tr,pre,h1,h2,h3,h4,h5,h6')) node.after('\n')
  return root.textContent.replace(/\n{3,}/g, '\n\n').trim()
}
