import { PetProfile } from "@/components/pet-profile"

export const metadata = { title: "반려동물 프로필" }
export default async function PetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <PetProfile id={id} key={id}/>
}
