import { MemoryView } from "@/components/memory-view"

export const metadata = { title: "추억" }
export default async function MemoryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <MemoryView id={id} key={id}/>
}
