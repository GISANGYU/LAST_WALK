import { LetterPage } from "@/components/letters"

export const metadata = { title: "편지 수정" }
export default async function EditLetterPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <LetterPage id={id} edit key={id}/>
}
