import { useEffect, useMemo, useRef, type MouseEvent } from 'react'
import { marked } from 'marked'
import DOMPurify from 'dompurify'
import { copyText, openExternal } from '../lib/native'
import { bi } from '../lib/i18n'

const ALLOWED_TAGS = [
  'a', 'p', 'br', 'hr', 'strong', 'em', 'del', 'code', 'pre', 'blockquote',
  'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'table', 'thead',
  'tbody', 'tr', 'th', 'td', 'input', 'span',
]

function decorate(container: HTMLElement) {
  container.querySelectorAll('pre').forEach((pre) => {
    if (pre.parentElement?.classList.contains('codeblock')) return
    const wrapper = document.createElement('div')
    wrapper.className = 'codeblock'
    const bar = document.createElement('div')
    bar.className = 'codeblock__bar'
    const language = pre.querySelector('code')?.className.match(/language-([\w+#-]+)/)?.[1] || 'code'
    const label = document.createElement('span')
    label.className = 'codeblock__lang'
    label.textContent = language === 'code' ? 'plain text' : language
    const copy = document.createElement('button')
    copy.type = 'button'
    copy.className = 'codeblock__copy'
    copy.textContent = bi('复制', 'Copy')
    bar.append(label, copy)
    pre.replaceWith(wrapper)
    wrapper.append(bar, pre)
  })
}

export function Markdown({ text, streaming = false }: { text: string; streaming?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const html = useMemo(() => {
    try {
      return String(marked.parse(text || '', { async: false, gfm: true, breaks: true }))
    } catch {
      return ''
    }
  }, [text])

  useEffect(() => {
    const container = ref.current
    if (!container) return
    container.innerHTML = DOMPurify.sanitize(html, {
      ALLOWED_TAGS,
      ALLOWED_ATTR: ['href', 'title', 'class', 'disabled', 'type', 'checked', 'align'],
      ALLOW_UNKNOWN_PROTOCOLS: false,
      FORBID_TAGS: ['style', 'script', 'iframe', 'form', 'object', 'embed'],
    })
    decorate(container)
    container.querySelectorAll('a').forEach((link) => {
      link.setAttribute('rel', 'noopener noreferrer')
    })
  }, [html])

  const onClick = (event: MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement
    const copyButton = target.closest('.codeblock__copy') as HTMLButtonElement | null
    if (copyButton) {
      const code = copyButton.closest('.codeblock')?.querySelector('code')?.textContent || ''
      void copyText(code).then((ok) => {
        if (!copyButton.isConnected) return
        copyButton.textContent = ok ? bi('已复制', 'Copied') : bi('复制失败', 'Copy failed')
        window.setTimeout(() => {
          if (copyButton.isConnected) copyButton.textContent = bi('复制', 'Copy')
        }, 1700)
      })
      return
    }
    const link = target.closest('a') as HTMLAnchorElement | null
    if (link && /^https?:\/\//i.test(link.getAttribute('href') || '')) {
      event.preventDefault()
      void openExternal(link.href)
    }
  }

  return <div ref={ref} className={streaming ? 'md md--streaming' : 'md'} onClick={onClick} />
}
