"use client"

import { useId, useState } from "react"
import { seoulToday, type LifeStatus, type Pet, type Sex } from "@/lib/contracts"
import { petCopy } from "@/copy/home"
import { api } from "./client"
import { petPayload } from "./pet-utils"
import { Button, Chip, Failure, Field, Sheet } from "./ui"

type SheetProps = { pet: Pet; onClose: () => void; onSaved: (pet: Pet) => void }

/**
 * "더 알려주기" — optional details moved out of the register form (작업 지시서 5.2 S04).
 * Mount it only while open; it starts from the current record each time.
 */
export function PetDetailsSheet({ pet, onClose, onSaved }: SheetProps) {
  const t = petCopy.details
  const formId = useId()
  const today = seoulToday()
  const [breed,setBreed] = useState(pet.breed || "")
  const [sex,setSex] = useState<Sex | "">(pet.sex || "")
  const [birthDate,setBirthDate] = useState(pet.birthDate || "")
  const [adoptionDate,setAdoptionDate] = useState(pet.adoptionDate || "")
  const [traits,setTraits] = useState(pet.traits || "")
  const [notes,setNotes] = useState(pet.appearanceNotes || "")
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState<unknown>()
  const sexes: { value: Sex | ""; label: string }[] = [
    { value:"male", label:petCopy.sex.male }, { value:"female", label:petCopy.sex.female },
    { value:"unknown", label:petCopy.sex.unknown }, { value:"", label:t.sexNone },
  ]

  async function save(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(undefined)
    try {
      const record = await api<Pet>("/pets/" + pet.id,"PATCH",petPayload(pet,{
        breed, sex:sex || null, birthDate:birthDate || null, adoptionDate:adoptionDate || null, traits, appearanceNotes:notes,
      }))
      onSaved(record)
      onClose()
    } catch (saveError) {
      setError(saveError)
      setBusy(false)
    }
  }

  return <Sheet open onClose={onClose} title={t.title}
    footer={<Button type="submit" form={formId} block disabled={busy}>{busy ? petCopy.edit.saving : t.save}</Button>}>
    <form id={formId} className="form-stack" onSubmit={save}>
      <p className="field-help">{t.intro}</p>
      <Field className="pet-field" label={t.breed} optional>
        <input name="breed" value={breed} maxLength={80} placeholder={t.breedPlaceholder} disabled={busy}
          onChange={event => setBreed(event.target.value)}/>
      </Field>
      <fieldset className="field-group">
        <legend>{t.sex} <span className="optional">선택</span></legend>
        <div className="chip-row pet-choice-chips" role="group" aria-label={t.sex}>
          {sexes.map(option => <Chip key={option.value || "none"} selected={sex === option.value} disabled={busy}
            onClick={() => setSex(option.value)}>{option.label}</Chip>)}
        </div>
      </fieldset>
      <Field className="pet-field" label={t.birthDate} optional help={t.dateHelp}>
        <input type="date" name="birthDate" value={birthDate} min="1950-01-01" max={today} disabled={busy}
          onChange={event => setBirthDate(event.target.value)}/>
      </Field>
      <Field className="pet-field" label={t.adoptionDate} optional help={t.dateHelp}>
        <input type="date" name="adoptionDate" value={adoptionDate} min={birthDate || "1950-01-01"} max={today} disabled={busy}
          onChange={event => setAdoptionDate(event.target.value)}/>
      </Field>
      <Field className="pet-field" label={t.traits} optional help="500자까지">
        <textarea name="traits" value={traits} rows={3} maxLength={500} placeholder={t.traitsPlaceholder} disabled={busy}
          onChange={event => setTraits(event.target.value)}/>
      </Field>
      <Field className="pet-field" label={t.notes} optional help="500자까지">
        <textarea name="appearanceNotes" value={notes} rows={3} maxLength={500} placeholder={t.notesPlaceholder} disabled={busy}
          onChange={event => setNotes(event.target.value)}/>
      </Field>
      {error ? <Failure error={error}/> : null}
    </form>
  </Sheet>
}

/**
 * "기억 공간 설정" — life status and memorial date, kept out of the main form and phrased as a gentle, optional choice.
 */
export function MemorialSheet({ pet, onClose, onSaved }: SheetProps) {
  const t = petCopy.memorial
  const formId = useId()
  const today = seoulToday()
  const [status,setStatus] = useState<LifeStatus>(pet.lifeStatus)
  const [date,setDate] = useState(pet.memorialDate || "")
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState<unknown>()
  const options: LifeStatus[] = ["living","deceased","undisclosed"]

  async function save(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(undefined)
    try {
      const record = await api<Pet>("/pets/" + pet.id,"PATCH",petPayload(pet,{ lifeStatus:status, memorialDate:date || null }))
      onSaved(record)
      onClose()
    } catch (saveError) {
      setError(saveError)
      setBusy(false)
    }
  }

  return <Sheet open onClose={onClose} title={t.title}
    footer={<Button type="submit" form={formId} block disabled={busy}>{busy ? petCopy.edit.saving : t.save}</Button>}>
    <form id={formId} className="form-stack" onSubmit={save}>
      <div className="memorial-intro">
        <p className="serif">{t.question}</p>
        <p className="field-help">{t.body}</p>
      </div>
      <fieldset className="field-group">
        <legend>{t.status} <span className="optional">선택</span></legend>
        <div className="choice-list">
          {options.map(option => <label key={option} className="choice-row">
            <input type="radio" name="lifeStatus" value={option} checked={status === option} disabled={busy}
              onChange={() => setStatus(option)}/>
            <span>{t.options[option]}</span>
          </label>)}
        </div>
      </fieldset>
      {status === "deceased" && <Field className="pet-field" label={t.date} optional help={t.dateHelp}>
        <input type="date" name="memorialDate" value={date} min="1950-01-01" max={today} disabled={busy}
          onChange={event => setDate(event.target.value)}/>
      </Field>}
      {error ? <Failure error={error}/> : null}
    </form>
  </Sheet>
}
