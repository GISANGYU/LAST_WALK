import { MemoryEditor } from "@/components/memory-editor"

export const metadata = { title: "추억 수정" }
export default async function EditMemoryPage({ params }: { params: Promise<{ id: string }> }) {
  return <MemoryEditor id={(await params).id}/>
}
