import type { Shop } from '../types.ts';
import { amazon } from './amazon.ts';

/** To support another shop, add a file next to this one and list it here. */
export const shops: Shop[] = [amazon];
