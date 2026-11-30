import { LetterPage } from "@/components/letters"

export const metadata = { title: "편지" }
export default async function LetterDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <LetterPage id={id} key={id}/>
}
