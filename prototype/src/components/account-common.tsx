"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, CircleCheck } from "lucide-react"
import { useCallback, useEffect, useState } from "react"
import { accountCopy as copy } from "@/copy/account"
import { ApiError, useStoredValue } from "./client"
import { Button, Failure, Loading } from "./ui"

/** "2026년 11월 29일" (서울 기준) */
export function longDate(value: string) {
  return new Intl.DateTimeFormat("ko-KR",{ dateStyle:"long",timeZone:"Asia/Seoul" }).format(new Date(value))
}

export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link href={href} className="back-link"><ArrowLeft aria-hidden="true"/> {children}</Link>
}

/* ── 계정 삭제 수신증 ───────────────────────────────────── */

const receiptKey = "last-walk-deletion-receipt"

/** 삭제 수신증을 읽고 쓰는 훅. 세션 저장소가 막혀 있으면 메모리에만 둡니다. */
export function useDeletionReceipt() {
  const [stored,store] = useStoredValue("session",receiptKey)
  const [memory,setMemory] = useState<string | null>(null)
  const receipt = stored || memory
  const save = useCallback((value: string) => { store(value); setMemory(value) },[store])
  const forget = useCallback(() => { store(null); setMemory(null) },[store])
  return { receipt, save, forget }
}

/** 삭제가 시작된 뒤에는 어떤 개인정보 화면에서든 진행 상태를 보여 줍니다. */
export function DeletionReceiptGate({ children }: { children: (start: (receipt: string) => void) => React.ReactNode }) {
  const { receipt, save, forget } = useDeletionReceipt()
  if (receipt) return <DeletionProgress receipt={receipt} forget={forget}/>
  return <>{children(save)}</>
}

type DeletionStatus = { status: string; phase: string; updatedAt: string; retryable: boolean }

function DeletionProgress({ receipt, forget: clear }: { receipt: string; forget: () => void }) {
  const router = useRouter()
  const [status,setStatus] = useState<DeletionStatus>()
  const [error,setError] = useState<unknown>()
  const [busy,setBusy] = useState(false)
  const call = useCallback(async (method: "GET" | "POST") => {
    const response = await fetch("/api/privacy/deletion-status",{ method, cache:"no-store", headers:{ "X-Deletion-Receipt":receipt } })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) throw new ApiError(payload.error?.code || "NETWORK",payload.error?.message || "상태를 확인하지 못했어요.",response.status)
    return payload.data as DeletionStatus
  },[receipt])
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    let stopped = false
    const poll = async () => {
      try {
        const next = await call("GET")
        if (stopped) return
        setStatus(next)
        setError(undefined)
        if (next.status === "running" || next.status === "queued") timer = setTimeout(poll,3000)
      } catch (pollError) { if (!stopped) setError(pollError) }
    }
    void poll()
    return () => { stopped = true; clearTimeout(timer) }
  },[call])
  async function resume() {
    setBusy(true)
    try { setStatus(await call("POST")) } catch (resumeError) { setError(resumeError) }
    finally { setBusy(false) }
  }
  function forget() {
    clear()
    router.replace("/")
  }
  const phase = status ? copy.progress.phase[status.phase] || status.phase : ""
  const done = status?.status === "succeeded"
  const failed = status?.status === "failed"
  const steps = ["generations","objects","verify","rows","auth"]
  const index = status ? (done ? steps.length : Math.max(0,steps.indexOf(status.phase))) : 0
  return <div className="narrow-page account-page">
    <section className="card form-stack deletion-progress">
      <h1>{copy.progress.title}</h1>
      {error ? <Failure error={error}/> : !status ? <Loading/> : <>
        <div className="progress-line" role="progressbar" aria-label={copy.progress.title} aria-valuemin={0}
          aria-valuemax={steps.length} aria-valuenow={index} aria-valuetext={done ? copy.progress.done : phase}>
          <span style={{ width:(index / steps.length * 100) + "%" }}/>
        </div>
        <div aria-live="polite" className={done ? "notice" : failed ? "failure" : "notice notice-info"}>
          {done && <CircleCheck aria-hidden="true"/>}
          <div>{done ? copy.progress.done : failed ? copy.progress.failed(phase) : copy.progress.running(phase)}
            {done && <p className="field-help">{copy.progress.doneNote}</p>}</div>
        </div>
      </>}
      <p className="field-help">{copy.progress.receiptNote}</p>
      <div className="button-row">
        {status?.retryable && <Button variant="danger-confirm" disabled={busy} onClick={resume}>{copy.progress.retry}</Button>}
        {done && <Button onClick={forget}>{copy.progress.home}</Button>}
      </div>
    </section>
  </div>
}
