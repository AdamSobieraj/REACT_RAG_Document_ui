import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

// Compose Tailwind classes: clsx joins truthy conditionals, twMerge resolves any
// conflicting utilities (last wins) so a prop can cleanly override a base class.
// The single place in the codebase that composes class strings.
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}
