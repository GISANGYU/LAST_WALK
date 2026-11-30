import { Memories } from "@/components/memories"

export const metadata = { title: "추억" }
const id = (value?: string) => value && /^[0-9a-f-]{36}$/.test(value) ? value : ""
export default async function MemoriesPage({ searchParams }: { searchParams: Promise<{ tab?: string; petId?: string }> }) {
  const { tab, petId } = await searchParams
  const initialTab = tab === "timeline" || tab === "letters" ? tab : "album"
  return <Memories initialTab={initialTab} initialPetId={id(petId)} key={initialTab + (petId || "")}/>
}
