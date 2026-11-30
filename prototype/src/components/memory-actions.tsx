"use client"

import { MoreHorizontal, Pencil, Trash2 } from "lucide-react"
import { useState } from "react"
import { Button, ButtonLink, Failure, Sheet } from "./ui"

/**
 * "⋯" overflow for a memory or letter: edit link and delete with an in-sheet confirmation step.
 * Delete is a grey text button first; the red filled button only appears on the confirmation step.
 */
export function OverflowActions({ label, title, editHref, editLabel, deleteLabel, confirmText, confirmLabel, cancelLabel, onDelete }: {
  label: string; title: string; editHref: string; editLabel: string; deleteLabel: string
  confirmText: string; confirmLabel: string; cancelLabel: string; onDelete: () => Promise<void>
}) {
  const [open,setOpen] = useState(false)
  const [confirming,setConfirming] = useState(false)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState<unknown>()
  const close = () => { if (busy) return; setOpen(false); setConfirming(false); setError(undefined) }
  async function remove() {
    setBusy(true)
    setError(undefined)
    try { await onDelete() } catch (removeError) { setError(removeError); setBusy(false) }
  }
  return <>
    <button type="button" className="icon-button overflow-button" aria-label={label} aria-haspopup="dialog"
      onClick={() => setOpen(true)}><MoreHorizontal aria-hidden="true"/></button>
    <Sheet open={open} onClose={close} title={title}>
      {confirming ? <div className="overflow-confirm">
        <p>{confirmText}</p>
        {error ? <Failure error={error}/> : null}
        <div className="button-row">
          <Button variant="danger-confirm" disabled={busy} onClick={remove}><Trash2 aria-hidden="true"/> {confirmLabel}</Button>
          <Button variant="secondary" disabled={busy} onClick={() => setConfirming(false)}>{cancelLabel}</Button>
        </div>
      </div> : <ul className="link-list overflow-list">
        <li><ButtonLink variant="ghost" className="overflow-item" href={editHref}><Pencil aria-hidden="true"/> {editLabel}</ButtonLink></li>
        <li><Button variant="danger" className="overflow-item" onClick={() => setConfirming(true)}><Trash2 aria-hidden="true"/> {deleteLabel}</Button></li>
      </ul>}
    </Sheet>
  </>
}
