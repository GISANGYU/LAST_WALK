"use client"

import { useState } from "react"
import { AlertTriangle, ArrowLeft } from "lucide-react"
import { statuses, statusLabel } from "@/lib/contracts"
import { ApiError, api, formatUsd, useData } from "./client"
import { ButtonLink, Card, Empty, Failure, Loading, StatusChip } from "./ui"

type Overview = {
  from: string; to: string; signups: number; activeUsers: number; requests: number; succeeded: number; failed: number;
  unknown: number; pending: number; mockRequests: number; realCalls: number; failureRate: number | null; avgSeconds: number | null;
  cost: { confirmedUsd: number; estimatedUsd: number; reservedOrUnknownUsd: number; unpricedCount: number; confirmedCount: number;
    estimatedCount: number; reservedOrUnknownCount: number; notChargedCount: number };
  byModel: { model: string; mode: string; requests: number; succeeded: number; failed: number; unknown: number }[];
  today: { day: string; globalAttempts: number; globalLimit: number; userLimit: number; remainingRequests: number;
    budgetUsd: number | null; spentUsd: number; remainingBudgetUsd: number | null; enabled: boolean; overrunPending: number };
}
type Row = {
  id: string; createdAt: string; status: (typeof statuses)[number]; mode: string; provider: string; model: string; errorCode: string | null;
  providerRequestId: string | null; leaseExpired: boolean;
  cost: { billingState: string; pricingVersion: string | null; reservedUsd: number; estimatedUsd: number | null; actualUsd: number | null; overReserve: boolean } | null;
}
type Settings = {
  userDailyLimit: number; globalDailyLimit: number; dailyBudgetUsd: number | null; enabled: boolean; version: number; updatedAt: string;
  role: "owner" | "operator";
  pricing: { provider: string; model: string; version: string; maxRequestUsd: string; sourceUrl: string; checkedOn: string; effectiveFrom: string }[];
  audit: { id: string; action: string; targetType: string; targetId: string | null; details: Record<string, unknown>; createdAt: string }[];
}
const utcDay = (offset = 0) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10)
const utcTime = (value: string) => new Date(value).toISOString().replace("T", " ").slice(0, 16) + " UTC"
const billingLabel: Record<string, string> = {
  reserved: "예약", estimated: "추정", confirmed: "확정", unknown: "미확정", not_charged: "미과금",
}

function Stat({ label, value, note, tone }: { label: string; value: string | number; note?: string; tone?: "primary" | "alert" }) {
  return <div className={"stat" + (tone ? " stat-" + tone : "")}><span>{label}</span><strong>{value}</strong>{note && <small>{note}</small>}</div>
}

/** 권한이 없거나 로그인이 필요할 때: 화면 골격(필터 등) 없이 메시지와 돌아가기만 보여 줍니다. */
function AdminFailure({ error, retry }: { error: unknown; retry?: () => void }) {
  const denied = error instanceof ApiError && error.status === 403
  return <div className="admin-page"><div className="admin-denied">
    <Failure error={error} retry={denied ? undefined : retry}/>
    {denied && <ButtonLink href="/mypage" variant="secondary"><ArrowLeft aria-hidden="true"/> 마이로 돌아가기</ButtonLink>}
  </div></div>
}

function Banner({ children }: { children: React.ReactNode }) {
  return <div className="failure" role="alert"><AlertTriangle aria-hidden="true"/><div>{children}</div></div>
}

export function AdminOverview() {
  const [from,setFrom] = useState(utcDay(-6))
  const [to,setTo] = useState(utcDay())
  const [mode,setMode] = useState("")
  const [model,setModel] = useState("")
  const query = new URLSearchParams({ from, to, ...(mode ? { mode } : {}), ...(model ? { model } : {}) })
  const data = useData<Overview>("/admin/overview?" + query)
  const o = data.data
  if (data.error) return <AdminFailure error={data.error} retry={data.refresh}/>
  return <div className="admin-page">
    <div className="page-heading"><div><h1>운영 대시보드</h1><p>모든 날짜와 집계는 UTC 기준이에요. 개인 사진·편지·프롬프트 본문은 표시하지 않아요.</p></div></div>
    {!o ? <Loading/> : <>
      {(!o.today.enabled || o.today.overrunPending > 0) && <div className="admin-banners">
        {!o.today.enabled && <Banner>AI 생성이 일시중지되어 있어요.</Banner>}
        {o.today.overrunPending > 0 && <Banner>예약 상한을 넘은 비용 {o.today.overrunPending}건이 확인을 기다리고 있어 신규 생성이 중단돼요.</Banner>}
      </div>}
      <section className="admin-section" aria-labelledby="admin-today">
        <div className="admin-section-head"><h2 id="admin-today">오늘 상태</h2><p>{o.today.day} UTC</p></div>
        <div className="stat-grid">
          <Stat tone={o.today.remainingRequests <= 0 ? "alert" : "primary"} label="남은 전체 요청" value={o.today.remainingRequests}
            note={o.today.globalAttempts + " / " + o.today.globalLimit + "회 사용"}/>
          <Stat tone={o.today.remainingBudgetUsd !== null && o.today.remainingBudgetUsd <= 0 ? "alert" : "primary"} label="남은 예산"
            value={o.today.remainingBudgetUsd === null ? "—" : formatUsd(o.today.remainingBudgetUsd)}/>
          <Stat label="사용(확정+상한)" value={formatUsd(o.today.spentUsd)}/>
          <Stat label="일일 예산" value={o.today.budgetUsd === null ? "미설정" : formatUsd(o.today.budgetUsd)} note={o.today.budgetUsd === null ? "실제 생성 차단" : undefined}/>
          <Stat label="사용자당 한도" value={o.today.userLimit + "회"}/>
        </div>
        <p className="field-help">앱 예산은 제공자 전체 청구액의 hard cap이 아니에요. 제공자 대시보드의 사용량 한도도 별도로 설정해 주세요.</p>
      </section>
    </>}
    <Card as="section" tone="sunken" aria-label="기간·조건">
      <div className="admin-filters">
        <label>시작일<input type="date" value={from} max={to} onChange={event => setFrom(event.target.value)}/></label>
        <label>종료일<input type="date" value={to} min={from} onChange={event => setTo(event.target.value)}/></label>
        <label>모드<select value={mode} onChange={event => setMode(event.target.value)}><option value="">전체</option><option value="real">실제</option><option value="mock">MOCK</option></select></label>
        <label>모델<input value={model} maxLength={120} placeholder="전체" onChange={event => setModel(event.target.value)}/></label>
      </div>
    </Card>
    {o && <>
      <section className="admin-section" aria-labelledby="admin-cost">
        <div className="admin-section-head"><h2 id="admin-cost">실제 AI 비용 (USD)</h2><p>{o.from} ~ {o.to}</p></div>
        <div className="stat-grid">
          <Stat tone="primary" label="확정" value={formatUsd(o.cost.confirmedUsd)} note={o.cost.confirmedCount + "건 · 청구 대조 완료"}/>
          <Stat label="추정" value={formatUsd(o.cost.estimatedUsd)} note={o.cost.estimatedCount + "건 · 사용량 기반, 청구액 아님"}/>
          <Stat label="예약·미확정 상한" value={formatUsd(o.cost.reservedOrUnknownUsd)} note={o.cost.reservedOrUnknownCount + "건 · 보수적 상한"}/>
          <Stat tone={o.cost.unpricedCount > 0 ? "alert" : undefined} label="가격 미확인" value={o.cost.unpricedCount + "건"} note="금액 미집계 (0원 아님)"/>
          <Stat label="미과금" value={o.cost.notChargedCount + "건"}/>
        </div>
      </section>
      <section className="admin-section" aria-labelledby="admin-usage">
        <div className="admin-section-head"><h2 id="admin-usage">사용자·생성</h2><p>{o.from} ~ {o.to}</p></div>
        <div className="stat-grid">
          <Stat tone="primary" label="생성 요청" value={o.requests}/>
          <Stat tone="primary" label="실패율" value={o.failureRate === null ? "N/A" : (o.failureRate * 100).toFixed(1) + "%"} note="실패 ÷ (성공+실패)"/>
          <Stat label="성공" value={o.succeeded}/>
          <Stat label="실패" value={o.failed}/>
          <Stat tone={o.unknown > 0 ? "alert" : undefined} label="확인 필요" value={o.unknown}/>
          <Stat label="대기·실행" value={o.pending}/>
          <Stat label="실제 호출" value={o.realCalls} note={"MOCK " + o.mockRequests + "건은 비용 제외"}/>
          <Stat label="평균 생성 시간" value={o.avgSeconds === null ? "N/A" : o.avgSeconds + "초"}/>
          <Stat label="신규 가입" value={o.signups}/>
          <Stat label="활동 사용자" value={o.activeUsers} note="생성·추억·편지 작성 기준"/>
        </div>
      </section>
      <section className="admin-section" aria-labelledby="admin-models"><h2 id="admin-models">모델별</h2>
        {o.byModel.length ? <div className="table-wrap"><table><thead><tr><th>모델</th><th>모드</th><th className="num">요청</th><th className="num">성공</th>
          <th className="num">실패</th><th className="num">확인 필요</th></tr></thead>
          <tbody>{o.byModel.map(row => <tr key={row.model + row.mode}><td>{row.model}</td><td className="nowrap">{row.mode === "mock" ? "MOCK" : "실제"}</td>
            <td className="num">{row.requests}</td><td className="num">{row.succeeded}</td><td className="num">{row.failed}</td><td className="num">{row.unknown}</td></tr>)}</tbody></table></div> :
          <Empty title="선택한 기간에 생성 기록이 없어요"/>}
      </section>
    </>}
  </div>
}

export function AdminGenerations() {
  const [status,setStatus] = useState("")
  const [from,setFrom] = useState(utcDay(-29))
  const [to,setTo] = useState(utcDay())
  const [pages,setPages] = useState<{ cursor: string; beforeId: string }[]>([])
  const [selected,setSelected] = useState<string | null>(null)
  const query = new URLSearchParams({ from, to, ...(status ? { status } : {}), ...(pages.at(-1) || {}) })
  const list = useData<{ items: Row[]; nextCursor: { cursor: string; beforeId: string } | null }>("/admin/generations?" + query)
  if (list.error instanceof ApiError && (list.error.status === 403 || list.error.status === 401)) return <AdminFailure error={list.error}/>
  return <div className="admin-page">
    <div className="page-heading"><div><h1>생성 기록</h1><p>최소 메타데이터만 표시해요. 확인 필요 작업은 제공자를 다시 호출하지 않고 사유와 함께 처리해요.</p></div></div>
    <Card as="section" tone="sunken" aria-label="조건">
      <div className="admin-filters admin-filters-3">
        <label>상태<select value={status} onChange={event => { setStatus(event.target.value); setPages([]) }}>
          <option value="">전체</option>{statuses.map(value => <option key={value} value={value}>{statusLabel[value]}</option>)}</select></label>
        <label>시작일<input type="date" value={from} onChange={event => { setFrom(event.target.value); setPages([]) }}/></label>
        <label>종료일<input type="date" value={to} onChange={event => { setTo(event.target.value); setPages([]) }}/></label>
      </div>
    </Card>
    {list.error ? <Failure error={list.error} retry={list.refresh}/> : !list.data ? <Loading/> : !list.data.items.length ?
      <Empty title="조건에 맞는 기록이 없어요"/> : <div className="table-wrap"><table>
        <thead><tr><th>시각</th><th>ID</th><th>모드·모델</th><th>상태</th><th>오류</th><th>비용</th><th>처리</th></tr></thead>
        <tbody>{list.data.items.map(row => <tr key={row.id}>
          <td className="nowrap">{utcTime(row.createdAt)}</td><td><code>{row.id.slice(0,8)}</code></td>
          <td>{row.mode === "mock" ? "MOCK" : "실제"} · {row.model}</td>
          <td><StatusChip status={row.status}/>{row.leaseExpired && <small className="block">임대 만료</small>}</td>
          <td>{row.errorCode || "—"}</td>
          <td>{row.cost ? <>{billingLabel[row.cost.billingState]}{row.cost.pricingVersion ? "" : row.mode === "real" ? " · 가격 미확인" : ""}
            <small className="block">예약 {formatUsd(row.cost.reservedUsd)} · 추정 {formatUsd(row.cost.estimatedUsd)} · 확정 {formatUsd(row.cost.actualUsd)}</small>
            {row.cost.overReserve && <small className="block warn">예약 상한 초과</small>}</> : "—"}</td>
          <td><button type="button" className="button button-small button-quiet" aria-expanded={selected === row.id}
            onClick={() => setSelected(selected === row.id ? null : row.id)}>처리</button></td>
        </tr>)}</tbody></table></div>}
    {selected && list.data && <Reconcile row={list.data.items.find(row => row.id === selected)!} done={() => { setSelected(null); list.refresh() }}/>}
    {(pages.length > 0 || list.data?.nextCursor) && <nav className="pagination" aria-label="생성 기록 페이지">
      <button type="button" className="button button-small button-quiet" disabled={!pages.length} onClick={() => setPages(pages.slice(0,-1))}>이전</button>
      <span aria-live="polite">{pages.length + 1} 페이지</span>
      <button type="button" className="button button-small button-quiet" disabled={!list.data?.nextCursor}
        onClick={() => { if (list.data?.nextCursor) setPages([...pages,list.data.nextCursor]) }}>다음</button>
    </nav>}
  </div>
}

function Reconcile({ row, done }: { row: Row; done: () => void }) {
  const actions = [
    ...(row.status === "unknown" || row.leaseExpired ? [["verify_output","저장된 결과 확인 후 성공 처리"],["resolve_failed","실패로 확정"]] : []),
    ...(row.mode === "real" ? [["confirm_cost","청구 금액 확정"],["mark_not_charged","미과금 확인"]] : []),
    ...(row.cost?.overReserve ? [["acknowledge_overrun","예약 상한 초과 확인"]] : []),
  ]
  const [action,setAction] = useState(actions[0]?.[0] || "")
  const [reason,setReason] = useState("")
  const [actualUsd,setActualUsd] = useState("")
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState<unknown>()
  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!window.confirm("이 작업을 기록과 함께 적용할까요?")) return
    setBusy(true)
    setError(undefined)
    try {
      await api("/admin/generations/" + row.id + "/reconcile","POST",{ action, reason, ...(action === "confirm_cost" ? { actualUsd } : {}) })
      done()
    } catch (submitError) {
      setError(submitError)
      setBusy(false)
    }
  }
  if (!actions.length) return <Card><p>이 기록에는 처리할 작업이 없어요.</p></Card>
  return <Card as="form" className="form-stack" onSubmit={submit} aria-label={"생성 " + row.id.slice(0,8) + " 처리"}>
    <h2>생성 {row.id.slice(0,8)} 처리</h2>
    <label>작업<select value={action} onChange={event => setAction(event.target.value)}>
      {actions.map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></label>
    {action === "confirm_cost" && <label>확정 금액 (USD)<input inputMode="decimal" pattern="\d{1,8}(\.\d{1,6})?" required value={actualUsd}
      onChange={event => setActualUsd(event.target.value)}/></label>}
    <label>사유 <span className="optional">감사 기록에 남아요</span><input required minLength={2} maxLength={200} value={reason}
      onChange={event => setReason(event.target.value)}/></label>
    {error ? <Failure error={error}/> : null}
    <div className="button-row"><button className="button" disabled={busy}>적용</button></div>
  </Card>
}

export function AdminSettings() {
  const data = useData<Settings>("/admin/settings")
  if (data.error) return <AdminFailure error={data.error} retry={data.refresh}/>
  if (!data.data) return <Loading/>
  return <SettingsForm settings={data.data} refresh={data.refresh} key={data.data.version}/>
}

function SettingsForm({ settings, refresh }: { settings: Settings; refresh: () => void }) {
  const [enabled,setEnabled] = useState(settings.enabled)
  const [userDailyLimit,setUser] = useState(String(settings.userDailyLimit))
  const [globalDailyLimit,setGlobal] = useState(String(settings.globalDailyLimit))
  const [budget,setBudget] = useState(settings.dailyBudgetUsd === null ? "" : String(settings.dailyBudgetUsd))
  const [reason,setReason] = useState("")
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState<unknown>()
  const owner = settings.role === "owner"
  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!window.confirm("운영 설정을 변경할까요? 변경 내용은 감사 기록에 남아요.")) return
    setBusy(true)
    setError(undefined)
    try {
      await api("/admin/settings","PATCH",{ version:settings.version, enabled, userDailyLimit:Number(userDailyLimit),
        globalDailyLimit:Number(globalDailyLimit), dailyBudgetUsd:budget.trim() ? budget.trim() : null, reason })
      refresh()
    } catch (saveError) {
      setError(saveError)
      setBusy(false)
    }
  }
  return <div className="admin-page form-page">
    <div className="page-heading"><div><h1>운영 설정</h1><p>정책 버전 {settings.version} · {utcTime(settings.updatedAt)} 변경</p></div></div>
    {!settings.enabled && <Banner>AI 생성이 일시중지되어 있어요.</Banner>}
    {!owner && <p className="notice">운영자 권한은 조회만 할 수 있어요. 변경은 소유자만 가능해요.</p>}
    <Card as="form" className="form-stack" onSubmit={submit}>
      <fieldset className="field-group" disabled={!owner || busy}>
        <legend>AI 생성</legend>
        <label className="checkbox-label"><input type="checkbox" checked={enabled} onChange={event => setEnabled(event.target.checked)}/> 새 생성 요청 허용</label>
        <div className="field-grid">
          <label>사용자당 일일 한도<input type="number" min={0} max={100000} required value={userDailyLimit} onChange={event => setUser(event.target.value)}/></label>
          <label>전체 일일 한도<input type="number" min={0} max={1000000} required value={globalDailyLimit} onChange={event => setGlobal(event.target.value)}/></label>
          <label>일일 예산 (USD, UTC) <span className="optional">비우면 실제 생성 차단</span><input inputMode="decimal" pattern="\d{1,8}(\.\d{1,6})?"
            value={budget} onChange={event => setBudget(event.target.value)}/></label>
        </div>
        <label>변경 사유<input required minLength={2} maxLength={200} value={reason} onChange={event => setReason(event.target.value)}/></label>
      </fieldset>
      {error ? <Failure error={error}/> : null}
      {owner && <div className="button-row"><button className="button" disabled={busy}>변경 적용</button></div>}
    </Card>
    <section className="admin-section" aria-labelledby="admin-pricing"><h2 id="admin-pricing">가격표</h2>
      {settings.pricing.length ? <div className="table-wrap"><table><thead><tr><th>모델</th><th>버전</th><th className="num">요청당 예약 상한</th><th>출처·확인일</th></tr></thead>
        <tbody>{settings.pricing.map(row => <tr key={row.model + row.version}><td>{row.provider} · {row.model}</td><td>{row.version}</td>
          <td className="num">{formatUsd(row.maxRequestUsd)}</td><td className="nowrap"><a href={row.sourceUrl} target="_blank" rel="noreferrer">출처</a> · {row.checkedOn}</td></tr>)}</tbody></table></div> :
        <Empty title="등록된 가격표가 없어요"><p>실제 모드 생성은 가격표가 등록될 때까지 차단돼요. README의 pnpm seed:pricing 절차를 참고해 주세요.</p></Empty>}
    </section>
    <section className="admin-section" aria-labelledby="admin-audit"><h2 id="admin-audit">최근 감사 기록</h2>
      {settings.audit.length ? <ul className="audit-list">{settings.audit.map(entry => <li key={entry.id}>
        <time>{utcTime(entry.createdAt)}</time> <strong>{entry.action}</strong> {entry.targetType}{entry.targetId ? " " + entry.targetId.slice(0,8) : ""}
        {typeof entry.details.reason === "string" && entry.details.reason ? <span> · {entry.details.reason}</span> : null}
      </li>)}</ul> : <Empty title="감사 기록이 없어요"/>}
    </section>
  </div>
}
