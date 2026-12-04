import { clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

/** Merge Tailwind class names, letting later classes win (shadcn/ui convention). */
export function cn(...inputs) {
  return twMerge(clsx(inputs))
}
