import { redirect } from "next/navigation"

import { getViewer } from "@/lib/viewer"

// Auth reads cookies, so this segment cannot prerender instantly.
export const instant = false

export default async function ProjectPage({ params }: { params: Promise<{ projectId: string }> }) {
  const viewer = await getViewer()
  if (!viewer.userId) redirect("/")
  const { projectId } = await params
  const { ProjectView } = await import("@/components/views/project-view")
  return <ProjectView userId={viewer.userId} testMode={viewer.testMode} projectId={projectId} />
}

export async function generateMetadata() {
  return { title: "Project" }
}
