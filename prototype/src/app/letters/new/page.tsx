import { LetterPage } from "@/components/letters"

export const metadata = { title: "편지 쓰기" }
export default async function NewLetterPage({ searchParams }: { searchParams: Promise<{ petId?: string }> }) {
  return <LetterPage petId={(await searchParams).petId}/>
}
