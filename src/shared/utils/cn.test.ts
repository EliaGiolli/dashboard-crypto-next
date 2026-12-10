import { describe, expect, it } from 'vitest'

import { cn } from './cn'

describe('cn', () => {
  it('joins class names and drops falsy values', () => {
    expect(cn('px-4', false, null, undefined, '', 'py-2')).toBe('px-4 py-2')
  })

  it('accepts the object and array forms clsx understands', () => {
    expect(cn(['flex', { hidden: false, 'items-center': true }])).toBe(
      'flex items-center'
    )
  })

  // The reason it is twMerge(clsx(...)) and not clsx alone: a variant's
  // default and a caller's override must not both reach the DOM, where the
  // winner would depend on stylesheet order rather than argument order.
  it('lets a later Tailwind class override a conflicting earlier one', () => {
    expect(cn('px-4 text-sm', 'px-2')).toBe('text-sm px-2')
    expect(cn('bg-slate-800', { 'bg-violet-600': true })).toBe('bg-violet-600')
  })

  it('keeps classes that only look alike', () => {
    expect(cn('text-sm', 'text-red-600')).toBe('text-sm text-red-600')
  })
})
