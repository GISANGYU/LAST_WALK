"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { ChevronRight, Plus, UserRound } from "lucide-react"
import type { Pet } from "@/lib/contracts"
import { home, petCopy } from "@/copy/home"
import { useData, useStoredValue } from "./client"
import { isMemorial, petImage, selectedPetKey } from "./pet-utils"
import { Avatar, Sheet } from "./ui"

/**
 * Header avatar of the current pet (작업 지시서 4.2). Opens a sheet to switch pets, add one, or go to 마이.
 * Rendered by the shell only for signed-in users.
 */
export function PetSwitcher() {
  const pathname = usePathname()
  const router = useRouter()
  const pets = useData<Pet[]>("/pets")
  const refresh = pets.refresh
  const [selected,setSelected] = useStoredValue("local",selectedPetKey)
  const [open,setOpen] = useState(false)
  const previousPath = useRef(pathname)
  useEffect(() => {
    if (previousPath.current === pathname) return
    previousPath.current = pathname
    refresh()
  },[pathname,refresh])

  const available = (pets.data || []).filter(pet => !pet.deleting)
  const current = available.find(pet => pet.id === selected) || available[0]
  const t = home.switcher

  function choose(pet: Pet) {
    setSelected(pet.id)
    setOpen(false)
    if (pathname.startsWith("/pets/")) router.push("/pets/" + pet.id)
    else if (pathname !== "/") router.push("/")
  }

  return <>
    <button type="button" className="header-avatar pet-switcher-trigger" aria-haspopup="dialog"
      aria-label={current ? t.label(current.name) : t.labelNone}
      onClick={() => { refresh(); setOpen(true) }}>
      <Avatar size="sm" name={current?.name || ""} src={current ? petImage(current) : null} memorial={isMemorial(current)} alt=""/>
    </button>
    <Sheet open={open} onClose={() => setOpen(false)} title={t.title}>
      <ul className="switcher-list">
        {(pets.data || []).map(pet => {
          const active = pet.id === current?.id
          const caption = pet.deleting ? t.deleting : active ? t.current :
            [pet.breed, petCopy.life[pet.lifeStatus]].filter(Boolean).join(" · ")
          return <li key={pet.id} className={isMemorial(pet) ? "memorial-mode" : undefined}>
            <button type="button" className="switcher-pick" aria-current={active ? "true" : undefined} disabled={pet.deleting}
              onClick={() => choose(pet)}>
              <Avatar name={pet.name} src={petImage(pet)} memorial={isMemorial(pet)} alt=""/>
              <span className="switcher-name"><strong>{pet.name}</strong>{caption && <small>{caption}</small>}</span>
            </button>
            <Link href={"/pets/" + pet.id} className="icon-button switcher-profile" aria-label={t.profile(pet.name)}
              onClick={() => setOpen(false)}><ChevronRight aria-hidden="true"/></Link>
          </li>
        })}
      </ul>
      <div className="switcher-actions">
        <Link href="/pets/new" className="link-button" onClick={() => setOpen(false)}><Plus aria-hidden="true"/>{t.add}</Link>
        <Link href="/mypage" className="link-button" onClick={() => setOpen(false)}><UserRound aria-hidden="true"/>{t.my}</Link>
      </div>
    </Sheet>
  </>
}
