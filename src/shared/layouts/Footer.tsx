import Link from "next/link"
import { Github, Twitter } from "lucide-react"

// Hoisted out of the render. Under cacheComponents, `new Date()` during a
// render is an unstable value that blocks the route from prerendering — the
// year is stable enough for a footer to read once at module load.
const CURRENT_YEAR = new Date().getFullYear()

export function Footer() {
  return (
    <footer
      className="bg-slate-800 w-full max-h-[500px] p-8 text-slate-200 border-t-2 border-t-violet-500"
      aria-labelledby="footer-id"
    >
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-6">
        
        {/* Logo / Nome App */}
        <h2 id="footer-id" className="text-3xl md:text-4xl text-violet-500">
          NexCoin
        </h2>

        {/* Link utili */}
        <ul className='hidden md:flex gap-6'>
            <li className='hover:bg-violet-300 hover:text-slate-800 hover:rounded-lg text-lg md:text-xl px-3 py-2 transition-colors duration-200 ease-in-out'>
                <Link href="/" className='block w-full h-full'>Chi siamo</Link>
            </li>
            <li className='hover:bg-violet-300 hover:text-slate-800 hover:rounded-lg text-lg md:text-xl px-3 py-2 transition-colors duration-200 ease-in-out'>
                <Link href="/crypto" className='block w-full h-full'>Le nostre Crypto</Link>
            </li>    
        </ul>

        {/*
          Social icons. An icon-only link has no accessible name of its own:
          screen readers announced both as just "link". The label names the
          destination and warns that it opens a new tab; the icon is hidden
          so it is not read as well.
        */}
        <div className="flex gap-4">
          <a
            href="https://github.com"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="NexCoin su GitHub (si apre in una nuova scheda)"
            className="hover:text-violet-300 transition-colors"
          >
            <Github size={30} aria-hidden="true" />
          </a>
          <a
            href="https://twitter.com"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="NexCoin su Twitter (si apre in una nuova scheda)"
            className="hover:text-violet-300 transition-colors"
          >
            <Twitter size={30} aria-hidden="true" />
          </a>
        </div>
      </div>

      {/* Credits / copyright. slate-400 on slate-800 is 5.71:1; the old
          gray-500 was 3.03:1, under AA for text this size. */}
      <div className="mt-6 text-center text-sm text-slate-400">
        &copy; {CURRENT_YEAR} NexCoin. Tutti i diritti riservati.
      </div>
    </footer>
  )
}
