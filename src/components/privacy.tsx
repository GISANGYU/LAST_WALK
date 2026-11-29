"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, Download, FileJson, ShieldAlert, ShieldCheck } from "lucide-react"
import { useCallback, useEffect, useState } from "react"
import { deleteConfirmation, policyVersion, type ConsentRecord, type ExportJob } from "@/lib/contracts"
import { ApiError, api, formatDate, useData, useStoredValue } from "./client"
import { Failure, Loading } from "./ui"

const receiptKey = "last-walk-deletion-receipt"
type DeletionStatus = { status: string; phase: string; updatedAt: string; retryable: boolean }
const phaseLabel: Record<string, string> = {
  queued: "대기", generations: "진행 중인 생성 확인", objects: "파일 삭제", verify: "남은 파일 확인", rows: "기록 삭제",
  auth: "계정 삭제", done: "완료",
}

export function Privacy() {
  const [stored,store] = useStoredValue("session",receiptKey)
  const [memoryReceipt,setReceipt] = useState<string | null>(null)
  const receipt = stored || memoryReceipt
  if (receipt) return <DeletionProgress receipt={receipt} forget={() => { store(null); setReceipt(null) }}/>
  return <div className="form-page">
    <Link href="/mypage" className="back-link"><ArrowLeft size={17}/> 마이</Link>
    <div className="page-heading"><div><h1>개인정보 설정</h1><p>동의 상태 확인과 철회, 데이터 내보내기, 계정 삭제를 할 수 있어요.</p></div></div>
    <Consent/>
    <Exports/>
    <DeleteAccount onStarted={value => { store(value); setReceipt(value) }}/>
  </div>
}

function Consent() {
  const consents = useData<ConsentRecord[]>("/consents")
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState<unknown>()
  const current = consents.data?.find(item => item.policyVersion === policyVersion)
  const active = current && !current.withdrawnAt
  async function withdraw() {
    if (!window.confirm("AI 사진 처리 동의를 철회할까요? 이후 새 캐릭터 생성이 차단되며, 대기 중인 요청은 실행되지 않아요.")) return
    setBusy(true)
    setError(undefined)
    try {
      await api("/consents/ai","DELETE")
      consents.refresh()
    } catch (withdrawError) { setError(withdrawError) }
    finally { setBusy(false) }
  }
  return <section className="panel form-stack">
    <h2><ShieldCheck size={20} aria-hidden="true"/> AI 사진 처리 동의</h2>
    <p className="field-help">캐릭터 생성 시 선택한 사진과 생성 옵션만 외부 이미지 편집 API(OpenAI)로 전송해요. 편지, 추억, 이메일은 전송하지 않아요.
      서비스 약관·개인정보 처리 안내와는 별개의 선택 동의이며, 문구는 팀과 법률 검토 후 확정돼요.</p>
    {consents.error ? <Failure error={consents.error} retry={consents.refresh}/> : !consents.data ? <Loading/> :
      <p role="status">{active ? "정책 " + policyVersion + " 버전에 " + formatDate(current.acceptedAt) + " 동의함" :
        current?.withdrawnAt ? formatDate(current.withdrawnAt) + " 철회함 · 다음 생성 때 다시 동의할 수 있어요" : "아직 동의하지 않았어요"}</p>}
    <p className="field-help">철회해도 이미 만든 캐릭터는 자동으로 삭제되지 않아요. 외부 제공자에 이미 전송된 데이터는 해당 제공자의 정책에 따라 처리돼요.</p>
    {error ? <Failure error={error}/> : null}
    {active && <div className="button-row"><button type="button" className="button button-quiet button-danger" disabled={busy} onClick={withdraw}>동의 철회</button></div>}
  </section>
}

function Exports() {
  const list = useData<ExportJob[]>("/privacy/exports")
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState<unknown>()
  async function create() {
    setBusy(true)
    setError(undefined)
    try {
      await api("/privacy/export","POST")
      list.refresh()
    } catch (createError) { setError(createError) }
    finally { setBusy(false) }
  }
  async function download(id: string) {
    setError(undefined)
    try {
      const job = await api<{ manifestUrl: string | null }>("/privacy/exports/" + id)
      if (job.manifestUrl) window.location.assign(job.manifestUrl)
    } catch (downloadError) { setError(downloadError) }
  }
  return <section className="panel form-stack">
    <h2><FileJson size={20} aria-hidden="true"/> 데이터 내보내기</h2>
    <p className="field-help">프로필, 반려동물, 사진 정보, 캐릭터 생성 기록(공개 옵션), 추억, 편지, 동의 기록을 JSON으로 받아요.
      사진 파일은 JSON 안의 파일 목록 링크로 하나씩 받을 수 있으며, 로그인한 본인만 열 수 있어요. 내보내기 파일은 24시간 뒤 만료돼요.</p>
    {list.error ? <Failure error={list.error} retry={list.refresh}/> : !list.data ? <Loading/> : list.data.length ?
      <ul className="link-list">{list.data.map(job => <li key={job.id}><span>{formatDate(job.createdAt)} · {job.status === "succeeded" ? "준비됨" : job.status}
        · {formatDate(job.expiresAt)} 만료</span>
        {job.status === "succeeded" && <button type="button" className="button button-small button-quiet" onClick={() => download(job.id)}>
          <Download size={15}/> 받기</button>}</li>)}</ul> : <p className="field-help">만든 내보내기 파일이 없어요.</p>}
    {error ? <Failure error={error}/> : null}
    <div className="button-row"><button type="button" className="button button-soft" disabled={busy} onClick={create}>{busy ? "만드는 중…" : "내보내기 만들기"}</button></div>
  </section>
}

function DeleteAccount({ onStarted }: { onStarted: (receipt: string) => void }) {
  const [step,setStep] = useState<"idle" | "code">("idle")
  const [demoCode,setDemoCode] = useState<string | null>(null)
  const [code,setCode] = useState("")
  const [confirmation,setConfirmation] = useState("")
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState<unknown>()
  async function requestCode() {
    setBusy(true)
    setError(undefined)
    try {
      const result = await api<{ sent: boolean; demoCode: string | null }>("/privacy/reauth","POST")
      setDemoCode(result.demoCode)
      setStep("code")
    } catch (requestError) { setError(requestError) }
    finally { setBusy(false) }
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(undefined)
    try {
      const result = await api<{ receipt: string }>("/privacy/delete-account","POST",{ confirmation, code })
      onStarted(result.receipt)
    } catch (deleteError) {
      setError(deleteError)
      setBusy(false)
    }
  }
  return <section className="panel form-stack danger-zone">
    <h2><ShieldAlert size={20} aria-hidden="true"/> 계정 삭제</h2>
    <ul className="field-help bullet-list">
      <li>등록한 반려동물, 원본 사진, 캐릭터 결과, 추억 사진과 썸네일, 편지, 동의 기록, 내보내기 파일, 프로필이 모두 삭제돼요.</li>
      <li>삭제를 시작하면 바로 로그아웃되고 새 요청은 모두 차단돼요. 이미 발급된 파일 링크는 최대 5분 동안 열릴 수 있어요.</li>
      <li>통계용 비식별 합계(날짜·모델·비용)만 남고 계정과의 연결은 제거돼요. 백업과 외부 AI 제공자에 남은 데이터는 즉시 완전 삭제를 약속할 수 없어요.</li>
    </ul>
    {step === "idle" ? <div className="button-row"><button type="button" className="button button-quiet button-danger" disabled={busy}
      onClick={requestCode}>본인 확인 코드 받기</button></div> :
      <form className="form-stack" onSubmit={submit}>
        {demoCode ? <p className="notice" role="status">로컬 체험용 확인 코드: <strong>{demoCode}</strong> (10분간 유효, 실제 서비스에서는 이메일로 발송돼요)</p> :
          <p className="notice" role="status">가입한 이메일로 확인 코드를 보냈어요.</p>}
        <label>확인 코드<input inputMode="numeric" autoComplete="one-time-code" value={code} onChange={event => setCode(event.target.value)}
          required pattern="[0-9]{6,10}" disabled={busy}/></label>
        <label>확인을 위해 &quot;{deleteConfirmation}&quot;를 입력해 주세요<input value={confirmation}
          onChange={event => setConfirmation(event.target.value)} required disabled={busy}/></label>
        {error ? <Failure error={error}/> : null}
        <div className="button-row"><button className="button button-danger" disabled={busy || confirmation !== deleteConfirmation}>
          {busy ? "삭제를 시작하는 중…" : "계정 영구 삭제"}</button></div>
      </form>}
    {step === "idle" && error ? <Failure error={error}/> : null}
  </section>
}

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
  return <div className="narrow-page">
    <section className="panel form-stack">
      <h1>계정 삭제 진행 상태</h1>
      <p className="field-help">이 화면의 상태 조회 수신증은 계정 정보와 분리되어 있으며 7일간 유효해요.</p>
      {error ? <Failure error={error}/> : !status ? <Loading/> : <div aria-live="polite" className="notice">
        {status.status === "succeeded" ? "계정과 데이터 삭제가 완료됐어요." :
          status.status === "failed" ? "일부 단계가 완료되지 않았어요 (" + (phaseLabel[status.phase] || status.phase) + "). 다시 시도할 수 있어요." :
          "삭제 중 · " + (phaseLabel[status.phase] || status.phase)}</div>}
      <div className="button-row">
        {status?.retryable && <button type="button" className="button button-danger" disabled={busy} onClick={resume}>삭제 다시 시도</button>}
        {status?.status === "succeeded" && <button type="button" className="button button-quiet" onClick={forget}>처음 화면으로</button>}
      </div>
    </section>
  </div>
}
