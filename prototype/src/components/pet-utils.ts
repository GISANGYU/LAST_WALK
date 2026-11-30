import { seoulToday, type Pet } from "@/lib/contracts"
import { petCopy } from "@/copy/home"

/** Home·switcher·profile share this key so the "current pet" follows the user across screens. */
export const selectedPetKey = "last-walk-selected-pet"

const dayNumber = (value: string) => Date.UTC(+value.slice(0,4), +value.slice(5,7) - 1, +value.slice(8,10)) / 86_400_000

/**
 * Days together, counted client-side from adoptionDate (fallback birthDate), the first day being day 1.
 * In memorial mode the count stops at memorialDate; without one it is omitted.
 */
export function daysTogether(pet: Pet, today = seoulToday()) {
  const start = pet.adoptionDate || pet.birthDate
  if (!start) return null
  const end = pet.lifeStatus === "deceased" ? pet.memorialDate : today
  if (!end || end < start) return null
  return dayNumber(end) - dayNumber(start) + 1
}

export function daysLine(pet: Pet) {
  const days = daysTogether(pet)
  if (!days) return null
  return pet.lifeStatus === "deceased" ? petCopy.daysMemorial(days) : petCopy.days(days)
}

/** Age in full years for living pets only; memorial pets show days together instead. */
export function ageLine(pet: Pet, today = seoulToday()) {
  if (!pet.birthDate || pet.lifeStatus === "deceased") return null
  const [by,bm,bd] = pet.birthDate.split("-").map(Number)
  const [ty,tm,td] = today.split("-").map(Number)
  const years = ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0)
  return years >= 0 ? petCopy.age(years) : null
}

/** Representative character first, then the first photo. */
export const petImage = (pet: Pet) => pet.representative?.url || pet.photos.find(photo => photo.url)?.url || null

export const isMemorial = (pet: Pet | undefined | null) => pet?.lifeStatus === "deceased"

/**
 * PATCH /api/pets/:id replaces name·breed·traits on every call, so each save sends the full record
 * merged with the changed fields. memorialDate is only sent while the pet is in memorial mode.
 */
export function petPayload(pet: Pet, changes: Partial<Pick<Pet,
  "name" | "breed" | "traits" | "birthDate" | "adoptionDate" | "sex" | "lifeStatus" | "memorialDate" | "appearanceNotes">>) {
  const next = { ...pet, ...changes }
  return {
    name: next.name,
    breed: next.breed || "",
    traits: next.traits || "",
    birthDate: next.birthDate || null,
    adoptionDate: next.adoptionDate || null,
    sex: next.sex || null,
    lifeStatus: next.lifeStatus,
    memorialDate: next.lifeStatus === "deceased" ? next.memorialDate || null : null,
    appearanceNotes: next.appearanceNotes || "",
  }
}
