import { Create } from "@/components/create"

export const metadata = { title: "캐릭터 만들기" }
export default async function CreatePage({ params,searchParams }: {
  params: Promise<{ petId: string }>; searchParams: Promise<{ parent?: string }>;
}) {
  const [{ petId },{ parent }] = await Promise.all([params,searchParams])
  return <Create petId={petId} parentId={parent}/>
}
