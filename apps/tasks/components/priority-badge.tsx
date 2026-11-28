import { Badge } from "@/components/reui/badge"
import { PRIORITY_LABELS, type Priority } from "@/lib/tasks"

export function PriorityBadge({ priority }: { priority: Priority }) {
  return (
    <Badge
      variant="outline"
      radius="full"
      className="priority-badge border-transparent"
      data-priority={priority}
    >
      {PRIORITY_LABELS[priority]}
    </Badge>
  )
}
