"use client"

import { format } from "date-fns"
import type { DateRange } from "react-day-picker"
import {
  ArrowDown01Icon,
  Calendar01Icon,
  XIcon,
  Flag01Icon,
  Folder01Icon,
  Tag01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { PRIORITY_COLORS, PRIORITY_LABELS, type Priority, type Project } from "@/lib/tasks"

export function TaskProjectPicker({
  projects,
  value,
  onSelect,
  label: labelOverride,
  onClear,
  prefix = true,
  className,
}: {
  projects: Project[]
  value: string
  onSelect: (projectId: string) => void
  label?: string
  onClear?: () => void
  prefix?: boolean
  className?: string
}) {
  const name = labelOverride ?? projects.find((project) => project.id === value)?.name ?? "Project"
  return (
    <div className="flex shrink-0 items-center">
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className={className}
              aria-label={`Project: ${name}`}
            />
          }
        >
          <HugeiconsIcon icon={Folder01Icon} aria-hidden="true" />
          <span className="truncate">
            {prefix ? "# " : ""}
            {name}
          </span>
          <HugeiconsIcon icon={ArrowDown01Icon} aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="min-w-48">
          <DropdownMenuRadioGroup value={value} onValueChange={onSelect}>
            {projects.map((project) => (
              <DropdownMenuRadioItem key={project.id} value={project.id}>
                {project.name}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      {onClear && name !== "Project" && (
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          aria-label="Clear project"
          onClick={onClear}
        >
          <HugeiconsIcon icon={XIcon} aria-hidden="true" />
        </Button>
      )}
    </div>
  )
}

export function TaskPriorityPicker({
  value,
  onSelect,
}: {
  value: Priority
  onSelect: (value: Priority) => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            size="sm"
            variant="ghost"
            aria-label={`Priority: ${PRIORITY_LABELS[value]}`}
          />
        }
      >
        <HugeiconsIcon
          icon={Flag01Icon}
          aria-hidden="true"
          style={{ color: PRIORITY_COLORS[value] }}
        />
        {PRIORITY_LABELS[value]}
        <HugeiconsIcon icon={ArrowDown01Icon} aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <TaskPriorityOptions value={value} onSelect={onSelect} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function TaskPriorityOptions({
  value,
  onSelect,
}: {
  value: Priority | null
  onSelect: (value: Priority) => void
}) {
  return (
    <DropdownMenuRadioGroup
      value={value ? String(value) : ""}
      onValueChange={(next) => onSelect(Number(next) as Priority)}
    >
      {([1, 2, 3, 4] as Priority[]).map((priority) => (
        <DropdownMenuRadioItem key={priority} value={String(priority)}>
          {PRIORITY_LABELS[priority]}
        </DropdownMenuRadioItem>
      ))}
    </DropdownMenuRadioGroup>
  )
}

export function TaskLabelBadges({
  labels,
  options,
  onChange,
}: {
  labels: string[]
  options: string[]
  onChange: (labels: string[]) => void
}) {
  const choices = [...new Set([...options, ...labels])].sort((a, b) => a.localeCompare(b))
  const shown = [...labels].sort((a, b) => a.localeCompare(b))
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Labels: ${shown.join(", ") || "none"}`}
        className="flex items-center gap-1"
      >
        {shown.length > 0 ? (
          shown.map((label) => (
            <Badge key={label} variant="outline" radius="full">
              {label}
            </Badge>
          ))
        ) : (
          <Badge variant="outline" radius="full" className="text-muted-foreground">
            Labels
          </Badge>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-40">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Labels</DropdownMenuLabel>
          {choices.length > 0 ? (
            choices.map((choice) => (
              <DropdownMenuCheckboxItem
                key={choice}
                checked={labels.includes(choice)}
                closeOnClick={false}
                onCheckedChange={(checked) =>
                  onChange(checked ? [...labels, choice] : labels.filter((item) => item !== choice))
                }
              >
                {choice}
              </DropdownMenuCheckboxItem>
            ))
          ) : (
            <div className="px-2 py-1.5 text-xs text-muted-foreground">
              No labels used on any task yet.
            </div>
          )}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Multi-select label picker styled like the other quick-add pickers. */
export function TaskLabelPicker({
  options,
  value,
  onChange,
  onAdd,
}: {
  options: string[]
  value: string[]
  onChange: (labels: string[]) => void
  onAdd?: () => void
}) {
  const choices = [...new Set([...options, ...value])].sort((a, b) => a.localeCompare(b))
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            size="sm"
            variant="ghost"
            aria-label={`Labels: ${[...value].sort((a, b) => a.localeCompare(b)).join(", ") || "none"}`}
          />
        }
      >
        <HugeiconsIcon icon={Tag01Icon} aria-hidden="true" />
        <span className="truncate">
          {value.length === 0 ? "Labels" : value.length === 1 ? value[0] : `${value.length} labels`}
        </span>
        <HugeiconsIcon icon={ArrowDown01Icon} aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-48">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Labels</DropdownMenuLabel>
          {choices.length > 0 ? (
            choices.map((choice) => (
              <DropdownMenuCheckboxItem
                key={choice}
                checked={value.includes(choice)}
                closeOnClick={false}
                onCheckedChange={(checked) =>
                  onChange(checked ? [...value, choice] : value.filter((item) => item !== choice))
                }
              >
                {choice}
              </DropdownMenuCheckboxItem>
            ))
          ) : (
            <div className="px-2 py-1.5 text-xs text-muted-foreground">
              No labels used on any task yet.
            </div>
          )}
        </DropdownMenuGroup>
        {onAdd && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onAdd}>
              <HugeiconsIcon icon={Tag01Icon} aria-hidden="true" />
              Add label
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function TaskDatePicker({
  mode,
  value,
  onSelect,
  onClear,
  compact = false,
  label: labelOverride,
  triggerClassName,
}:
  | {
      mode: "single"
      value?: Date
      onSelect: (value: Date | undefined) => void
      onClear?: () => void
      compact?: boolean
      label?: string
      triggerClassName?: string
    }
  | {
      mode: "range"
      value?: DateRange
      onSelect: (value: DateRange | undefined) => void
      onClear?: () => void
      compact?: boolean
      label?: string
      triggerClassName?: string
    }) {
  const label =
    labelOverride ??
    (mode === "single"
      ? value
        ? format(value, "EEE, LLL d")
        : "Date"
      : value?.from
        ? value.to
          ? `${format(value.from, "LLL dd, y")} - ${format(value.to, "LLL dd, y")}`
          : format(value.from, "LLL dd, y")
        : "No dates")

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size={compact ? "sm" : undefined}
            aria-label={`Dates: ${label}`}
            className={`max-w-full justify-start ${triggerClassName ?? ""}`}
          />
        }
      >
        <HugeiconsIcon icon={Calendar01Icon} aria-hidden="true" />
        <span className="truncate">{label}</span>
        <HugeiconsIcon icon={ArrowDown01Icon} aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto">
        {mode === "single" ? (
          <Calendar mode="single" selected={value} onSelect={onSelect} />
        ) : (
          <Calendar mode="range" selected={value} onSelect={onSelect} />
        )}
        {onClear && (
          <Button type="button" variant="outline" size="sm" onClick={onClear}>
            Clear dates
          </Button>
        )}
      </PopoverContent>
    </Popover>
  )
}
