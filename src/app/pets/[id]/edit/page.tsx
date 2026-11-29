import { PetEditor } from "@/components/pet-editor"

export const metadata = { title: "반려동물 정보 수정" }
export default async function EditPetPage({ params }: { params: Promise<{ id: string }> }) {
  return <PetEditor id={(await params).id}/>
}
