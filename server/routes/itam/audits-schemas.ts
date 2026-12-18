import { z } from 'zod';

import {
  ASSIGNEE_TYPES,
  DEVICE_OWNERSHIPS,
  DEVICE_STATUSES,
} from '../../providers/itam/device-status.js';
import { AUDIT_RESOLUTIONS } from '../../providers/itam/audits.js';

/** `/api/itam/audits`: tasks, their items, counting and difference handling. */
const id = z.string().min(1).max(64);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const scopeSchema = z
  .object({
    locationIds: z.array(id).max(200).optional(),
    departmentIds: z.array(id).max(200).optional(),
    categoryIds: z.array(id).max(200).optional(),
    deviceIds: z.array(id).max(5000).optional(),
  })
  .strict();

export const taskSchema = z.object({
  name: z.string().trim().min(1).max(255),
  scope: scopeSchema,
  plannedStart: date,
  plannedEnd: date,
  executorIds: z.array(id).min(1).max(50),
  // Starts at whoever creates the task when not named; required once set.
  ownerId: id.optional(),
  notes: z.string().max(20000).nullable().optional(),
});

const countSchema = z
  .object({
    itemId: id.optional(),
    deviceId: id.optional(),
    result: z.enum(['matched', 'mismatch', 'notFound']),
    actualLocationId: id.nullable().optional(),
    actualAssigneeId: id.nullable().optional(),
    actualAssigneeType: z.enum(ASSIGNEE_TYPES).nullable().optional(),
    actualStatus: z.enum(DEVICE_STATUSES).nullable().optional(),
    notes: z.string().max(2000).nullable().optional(),
  })
  .strict();

const resolveSchema = z
  .object({
    itemId: id,
    resolution: z.enum(
      AUDIT_RESOLUTIONS.filter((r) => r !== 'unresolved') as [
        'updateToActual',
        'markLost',
        'register',
        'markVerified',
      ],
    ),
    modelId: id.optional(),
    locationId: id.optional(),
    serialNo: z.string().trim().max(128).nullable().optional(),
    // Registering an unregistered item creates a device, so it asks what
    // the device page asks.
    name: z.string().trim().max(255).nullable().optional(),
    departmentId: id.nullable().optional(),
    ownership: z.enum(DEVICE_OWNERSHIPS).nullable().optional(),
    vendorId: id.nullable().optional(),
    purchasePrice: z.number().min(0).nullable().optional(),
    purchaseDate: date.nullable().optional(),
    warrantyEndDate: date.nullable().optional(),
    notes: z.string().max(20000).nullable().optional(),
    ownerId: id.nullable().optional(),
    reason: z.string().trim().max(2000).optional(),
  })
  .strict();

export const countInput = z
  .object({ items: z.array(countSchema).min(1).max(500) })
  .strict();
export const unregisteredInput = z
  .object({
    label: z.string().trim().min(1).max(255),
    actualLocationId: id.nullable().optional(),
    notes: z.string().max(2000).nullable().optional(),
  })
  .strict();
export const resolveInput = z
  .object({ items: z.array(resolveSchema).min(1).max(500) })
  .strict();
export const cancelInput = z
  .object({ reason: z.string().trim().min(1).max(2000) })
  .strict();
