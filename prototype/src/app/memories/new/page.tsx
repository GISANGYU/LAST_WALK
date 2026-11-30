import { MemoryEditor } from "@/components/memory-editor"

export const metadata = { title: "추억 남기기" }
export default async function NewMemoryPage({ searchParams }: { searchParams: Promise<{ petId?: string }> }) {
  return <MemoryEditor petId={(await searchParams).petId}/>
}
