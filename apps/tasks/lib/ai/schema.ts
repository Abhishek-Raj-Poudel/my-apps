import { z } from "zod"

/** What the model is allowed to send as a destination (id values are aliases server-side). */
export const DestinationSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("existing"), project_id: z.string().min(1) }),
  z.object({ type: z.literal("new_project"), name: z.string().min(1).max(120) }),
  z.object({ type: z.literal("inbox") }),
])

export const PrioritySchema = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)])

export const DraftItemSchema = z.object({
  draft_id: z.string().min(1).max(80),
  title: z.string().min(1).max(200),
  description: z.string().max(2000),
  destination: DestinationSchema,
  due_date: z.string().max(10),
  priority: PrioritySchema,
  confidence: z.number().min(0).max(1),
  original_text: z.string().max(4000),
})

export const ProjectRefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(120),
  kind: z.enum(["regular", "inbox"]),
})

export const BrainDumpRequestSchema = z.object({
  mode: z.enum(["draft", "followup"]),
  text: z.string().min(1).max(8000),
  projects: z.array(ProjectRefSchema).max(100),
  draft: z.array(DraftItemSchema).max(100).optional(),
  contextProjectId: z.string().max(80).nullable().optional(),
  now: z.string().min(1).max(40),
  timezone: z.string().min(1).max(80),
  idempotencyKey: z.string().min(1).max(100),
})

export const AddOperationSchema = z.object({
  op: z.literal("add_item"),
  item: DraftItemSchema,
})
export const UpdateOperationSchema = z.object({
  op: z.literal("update_item"),
  draft_id: z.string().min(1),
  fields: DraftItemSchema.partial(),
})
export const RemoveOperationSchema = z.object({
  op: z.literal("remove_item"),
  draft_id: z.string().min(1),
})
export const OperationSchema = z.discriminatedUnion("op", [
  AddOperationSchema,
  UpdateOperationSchema,
  RemoveOperationSchema,
])

export const BrainDumpResponseSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("draft"), items: z.array(DraftItemSchema).max(100) }),
  z.object({ mode: z.literal("followup"), operations: z.array(OperationSchema).max(100) }),
])

export type Destination = z.infer<typeof DestinationSchema>
export type DraftItem = z.infer<typeof DraftItemSchema>
export type ProjectRef = z.infer<typeof ProjectRefSchema>
export type BrainDumpRequest = z.infer<typeof BrainDumpRequestSchema>
export type BrainDumpResponse = z.infer<typeof BrainDumpResponseSchema>
export type Operation = z.infer<typeof OperationSchema>
