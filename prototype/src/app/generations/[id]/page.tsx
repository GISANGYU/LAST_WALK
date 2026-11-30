import { Result } from "@/components/result"

export const metadata = { title: "캐릭터 결과" }
export default async function GenerationPage({ params }: { params: Promise<{ id: string }> }) {
  return <Result id={(await params).id}/>
}
