import { History } from "@/components/history"

export const metadata = { title: "내 캐릭터" }
export default async function HistoryPage({ searchParams }: { searchParams: Promise<{ petId?: string }> }) {
  const { petId } = await searchParams
  return <History initialPetId={petId && /^[0-9a-f-]{36}$/.test(petId) ? petId : ""} key={petId || "all"}/>
}
