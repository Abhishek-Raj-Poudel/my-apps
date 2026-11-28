import { notFound, redirect } from "next/navigation"

import { createClient } from "@/lib/supabase/server"
import { getViewer } from "@/lib/viewer"

// Auth reads cookies, so this segment cannot prerender instantly.
export const instant = false

export default async function ProjectPage({ params }: { params: Promise<{ projectId: string }> }) {
  const viewer = await getViewer()
  if (!viewer.userId) redirect("/")
  const { projectId } = await params
  if (viewer.testMode) {
    const { ProjectView } = await import("@/components/views/project-view")
    return <ProjectView userId={viewer.userId} testMode projectId={projectId} />
  }
  const supabase = await createClient()
  const { data, error } = await supabase.from("projects").select("id").eq("id", projectId).single()
  if (error || !data) notFound()
  const { ProjectView } = await import("@/components/views/project-view")
  return <ProjectView userId={viewer.userId} testMode={false} projectId={projectId} />
}

export async function generateMetadata({ params }: { params: Promise<{ projectId: string }> }) {
  const viewer = await getViewer()
  if (!viewer.userId) return { title: "Project" }
  const { projectId } = await params
  if (viewer.testMode) return { title: "Project" }
  const supabase = await createClient()
  const { data } = await supabase.from("projects").select("name").eq("id", projectId).single()
  return { title: data?.name ?? "Project" }
}
