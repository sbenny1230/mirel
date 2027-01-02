import type { Occasion } from './types';

/** What to call an occasion: its own name if it has one, otherwise its type. */
export function occasionName({ label, type }: Pick<Occasion, 'label' | 'type'>): string {
  return label ?? (type === 'birthday' ? 'Birthday' : 'Anniversary');
}
