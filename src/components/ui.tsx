"use client"

import Link from "next/link"
import { useEffect } from "react"
import { AlertCircle, ArrowRight, LoaderCircle, PawPrint } from "lucide-react"
import { ApiError, message } from "./client"
import { statusLabel, type Status } from "@/lib/contracts"

export function Failure({ error, retry }: { error: unknown; retry?: () => void }) {
  if (error instanceof ApiError && error.status === 401) {
    return <div className="empty"><PawPrint aria-hidden="true"/><h2>로그인이 필요해요</h2>
      <Link href="/login" className="button">로그인 <ArrowRight size={17}/></Link></div>
  }
  return <div className="failure" role="alert"><AlertCircle size={19} aria-hidden="true"/>
    <div>{message(error)}
      {error instanceof ApiError && error.requestId && error.status >= 500 &&
        <small className="request-id">문의 번호 {error.requestId}</small>}
      {retry && <button type="button" className="text-button" onClick={retry}>다시 불러오기</button>}
    </div></div>
}

export function Loading({ label = "불러오는 중" }: { label?: string }) {
  return <div className="loading" role="status"><LoaderCircle size={19} className="spin" aria-hidden="true"/>{label}</div>
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return <div className="empty"><span className="icon-box"><PawPrint size={25} aria-hidden="true"/></span>
    <h3>{title}</h3>{children}</div>
}

export function StatusChip({ status }: { status: Status }) {
  return <span className={"status status-" + status}>{statusLabel[status]}</span>
}

/** Warns before leaving the page while a form has unsaved changes. */
export function useUnsavedWarning(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return
    const handler = (event: BeforeUnloadEvent) => { event.preventDefault() }
    window.addEventListener("beforeunload", handler)
    return () => window.removeEventListener("beforeunload", handler)
  }, [dirty])
  return () => !dirty || window.confirm("저장하지 않은 내용이 있어요. 이 화면을 떠날까요?")
}

export function PetFilter({ pets, value, onChange, label = "반려동물", all = "전체 반려동물" }: {
  pets: { id: string; name: string; deleting?: boolean }[]; value: string; onChange: (value: string) => void; label?: string; all?: string | null;
}) {
  return <label>{label}<select aria-label={label + " 선택"} value={value} onChange={event => onChange(event.target.value)}>
    {all !== null && <option value="">{all}</option>}
    {pets.filter(pet => !pet.deleting).map(pet => <option key={pet.id} value={pet.id}>{pet.name}</option>)}
  </select></label>
}
