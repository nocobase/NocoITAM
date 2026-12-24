import { z } from 'zod';

// Totals describe the entire holding. A single order line can trigger one
// device creation per unit, so it retains the smaller batch limit.
export const inventoryTotal = z.int().min(0).max(1_000_000);
export const price = z.number().min(0);
export const lineQuantity = z.int().min(1).max(10_000);
