import { useEffect, useState } from 'react'

const WORDS = ['creators', 'streamers', 'YouTubers', 'TikTokers', 'GTA players']
const EVERY_MS = 2400

/** "creators" turning into "streamers", "YouTubers", ...: each word slides up in while the old one slides out. */
export default function RotatingWord() {
  const [index, setIndex] = useState(0)
  const [previous, setPrevious] = useState<number | null>(null)

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = setInterval(() => {
      setIndex((i) => {
        setPrevious(i)
        return (i + 1) % WORDS.length
      })
    }, EVERY_MS)
    return () => clearInterval(timer)
  }, [])

  return (
    <>
      <span className="visually-hidden">{WORDS[0]}</span>
      {/* Every word sits in the same spot, so the line keeps the width of the longest one and never jumps. */}
      <span className="rotator" aria-hidden="true">
        {WORDS.map((word, i) => (
          <span key={word} className={i === index ? 'in' : i === previous ? 'out' : undefined}>{word}</span>
        ))}
      </span>
    </>
  )
}
