"use client"

/**
 * 공통 UI 컴포넌트(W0). 스타일은 src/styles/components.css.
 * 원칙: 화면당 기본(primary) 버튼 1개 · 카드는 1순위 정보에만 · 색은 토큰으로만.
 */
import Image from "next/image"
import Link from "next/link"
import { cloneElement, isValidElement, useEffect, useId, useRef } from "react"
import { AlertCircle, ArrowRight, LoaderCircle, PawPrint, UserRound, X } from "lucide-react"
import { ApiError, message } from "./client"
import { statusLabel, type Status } from "@/lib/contracts"
import { ko } from "@/copy/ko"

const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(" ")

/* ── Button ─────────────────────────────────────────────── */

export type ButtonVariant = "primary" | "secondary" | "tonal" | "ghost" | "danger" | "danger-confirm"
export type ButtonSize = "small" | "medium" | "large"
const variantClass: Record<ButtonVariant, string> = {
  primary: "",
  secondary: "button-quiet",
  tonal: "button-soft",
  ghost: "button-ghost",
  danger: "button-quiet button-danger",
  "danger-confirm": "button-danger",
}
const sizeClass: Record<ButtonSize, string> = { small: "button-small", medium: "", large: "button-large" }

type ButtonStyle = { variant?: ButtonVariant; size?: ButtonSize; block?: boolean }
export function buttonClass({ variant = "primary", size = "medium", block }: ButtonStyle = {}, extra?: string) {
  return cx("button", variantClass[variant], sizeClass[size], block && "button-block", extra)
}

/** 기본은 `type="button"`. 폼 제출 버튼은 `type="submit"`을 명시하세요. */
export function Button({ variant, size, block, className, type = "button", ...props }:
  ButtonStyle & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type={type} className={buttonClass({ variant,size,block },className)} {...props}/>
}

export function ButtonLink({ variant, size, block, className, ...props }:
  ButtonStyle & React.ComponentProps<typeof Link>) {
  return <Link className={buttonClass({ variant,size,block },className)} {...props}/>
}

/* ── Card ───────────────────────────────────────────────── */

/** 화면의 1순위 정보에만 쓰세요. `keepsake`는 대표 캐릭터 같은 "소장품"에만(그림자 1단계). */
export function Card({ as: Tag = "div", tone = "default", flush, className, ...props }: {
  as?: "div" | "section" | "article" | "figure" | "form" | "fieldset"; tone?: "default" | "keepsake" | "sunken"; flush?: boolean
} & React.HTMLAttributes<HTMLElement>) {
  return <Tag className={cx("card", tone === "keepsake" && "card-keepsake", tone === "sunken" && "card-sunken", flush && "card-flush", className)} {...props}/>
}

/* ── Chip · Badge ───────────────────────────────────────── */

/** 필터·전환용 토글 칩. `selected`를 주면 aria-pressed로 노출됩니다. */
export function Chip({ selected, className, type = "button", ...props }:
  { selected?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type={type} className={cx("chip",className)} aria-pressed={selected} {...props}/>
}

export function ChipLink({ className, ...props }: React.ComponentProps<typeof Link>) {
  return <Link className={cx("chip",className)} {...props}/>
}

export function Badge({ tone = "neutral", className, ...props }:
  { tone?: "neutral" | "accent" | "brand" | "memorial" | "overlay" } & React.HTMLAttributes<HTMLSpanElement>) {
  return <span className={cx("badge", tone !== "neutral" && "badge-" + tone, className)} {...props}/>
}

/* ── Segmented ──────────────────────────────────────────── */

export type SegmentOption<T extends string> = { value: T; label: React.ReactNode }

/**
 * 2~4개 중 하나를 고르는 버튼 묶음(드롭다운 대체).
 * 같은 화면 안의 콘텐츠 전환이면 `mode="tabs"`로 탭 역할(role=tab)을 씁니다.
 */
export function Segmented<T extends string>({ options, value, onChange, label, mode = "buttons", disabled, className }: {
  options: readonly SegmentOption<T>[]; value: T; onChange: (value: T) => void; label: string
  mode?: "buttons" | "tabs"; disabled?: boolean; className?: string
}) {
  const tabs = mode === "tabs"
  // Tabs follow the WAI-ARIA pattern: one tab stop, arrow/Home/End keys move and activate.
  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (!tabs || disabled) return
    const index = options.findIndex(option => option.value === value)
    const next = event.key === "ArrowRight" ? index + 1 : event.key === "ArrowLeft" ? index - 1
      : event.key === "Home" ? 0 : event.key === "End" ? options.length - 1 : null
    if (next === null) return
    event.preventDefault()
    const target = (next + options.length) % options.length
    onChange(options[target].value)
    const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>("[role=tab]")
    buttons[target]?.focus()
  }
  return <div className={cx("segmented",className)} role={tabs ? "tablist" : "group"} aria-label={label} onKeyDown={onKeyDown}>
    {options.map(option => {
      const active = option.value === value
      return <button key={option.value} type="button" className="segmented-item" disabled={disabled}
        role={tabs ? "tab" : undefined} aria-selected={tabs ? active : undefined} aria-pressed={tabs ? undefined : active}
        tabIndex={tabs && !active ? -1 : undefined} onClick={() => onChange(option.value)}>{option.label}</button>
    })}
  </div>
}

/* ── Sheet ──────────────────────────────────────────────── */

/** 모바일 하단 시트 / 데스크톱 모달. `<dialog>`라 포커스 가두기·Esc 닫기가 기본 동작합니다. */
export function Sheet({ open, onClose, title, children, footer, className }: {
  open: boolean; onClose: () => void; title: string; children: React.ReactNode; footer?: React.ReactNode; className?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  },[open])
  return <dialog ref={ref} className={cx("sheet",className)} aria-labelledby={titleId}
    onClose={onClose} onCancel={event => { event.preventDefault(); onClose() }}
    onClick={event => { if (event.target === event.currentTarget) onClose() }}>
    <div className="sheet-handle" aria-hidden="true"/>
    <div className="sheet-header">
      <h2 id={titleId}>{title}</h2>
      <button type="button" className="icon-button" onClick={onClose} aria-label={ko.common.close}><X aria-hidden="true"/></button>
    </div>
    <div className="sheet-body">{children}</div>
    {footer && <div className="sheet-footer">{footer}</div>}
  </dialog>
}

/* ── StickyActionBar ────────────────────────────────────── */

/**
 * 입력 화면 하단 고정 저장 바. 입력 화면에서는 셸이 하단 탭을 숨기고 여백을 확보합니다.
 * `reason`은 기본 버튼이 비활성일 때 그 이유를 버튼 옆에 보여 줍니다.
 */
export function StickyActionBar({ children, reason, label = "저장 동작" }: {
  children: React.ReactNode; reason?: React.ReactNode; label?: string
}) {
  return <div className="action-bar" role="region" aria-label={label}><div className="action-bar-inner">
    {reason ? <p className="disabled-reason" aria-live="polite">{reason}</p> : null}
    {children}
  </div></div>
}

/* ── Field ──────────────────────────────────────────────── */

/**
 * 라벨·도움말·오류를 한 입력에 묶습니다. 자식은 input/select/textarea 하나.
 * 도움말과 오류는 aria-describedby로, 오류는 aria-invalid로 연결됩니다.
 */
export function Field({ label, optional, help, error, children, className }: {
  label: React.ReactNode; optional?: boolean; help?: React.ReactNode; error?: React.ReactNode
  children: React.ReactElement<React.InputHTMLAttributes<HTMLElement>>; className?: string
}) {
  const id = useId()
  const helpId = help ? id + "-help" : undefined
  const errorId = error ? id + "-error" : undefined
  const describedBy = [children.props["aria-describedby"],helpId,errorId].filter(Boolean).join(" ") || undefined
  const control = isValidElement(children) ? cloneElement(children,{
    "aria-describedby":describedBy,
    "aria-invalid":error ? true : children.props["aria-invalid"],
  }) : children
  return <div className={cx("field",className)}>
    <label>
      <span className="field-label">{label}{optional && <span className="optional">{ko.common.optional}</span>}</span>
      {control}
    </label>
    {help && <p className="field-help" id={helpId}>{help}</p>}
    {error && <p className="field-error" id={errorId} role="alert">{error}</p>}
  </div>
}

/* ── Avatar ─────────────────────────────────────────────── */

export function Avatar({ src, name, size = "md", memorial, className, alt }: {
  src?: string | null; name: string; size?: "sm" | "md" | "lg" | "xl"; memorial?: boolean; className?: string; alt?: string
}) {
  const px = { sm:32, md:40, lg:72, xl:96 }[size]
  return <span className={cx("avatar", size !== "md" && "avatar-" + size, memorial && "avatar-memorial", className)}>
    {src ? <Image src={src} fill unoptimized sizes={px + "px"} alt={alt ?? name}/> :
      <>{name.trim() ? <span aria-hidden="true">{initial(name)}</span> : <UserRound size={px * .5} aria-hidden="true"/>}
        {alt !== "" && (alt ?? name) && <span className="sr-only">{alt ?? name}</span>}</>}
  </span>
}
const initial = (name: string) => Array.from(name.trim())[0]?.toUpperCase()

/* ── EmptyState ─────────────────────────────────────────── */

/**
 * 빈 상태: 삽화(IMG-3) 또는 아이콘 + 제목 + 한 줄 설명 + 행동 버튼 1개.
 * 빈 상태 안에는 항상 누를 것이 있어야 합니다(`action`).
 */
export function EmptyState({ title, description, art, icon, action, children, headingLevel = 2 }: {
  title: string; description?: React.ReactNode; art?: { src: string; alt?: string }; icon?: React.ReactNode
  action?: React.ReactNode; children?: React.ReactNode; headingLevel?: 2 | 3
}) {
  const Heading = headingLevel === 2 ? "h2" : "h3"
  return <div className="empty-state">
    {art ? <span className="empty-state-art"><Image src={art.src} fill sizes="200px" alt={art.alt ?? ""}/></span> :
      <span className="icon-box" aria-hidden="true">{icon ?? <PawPrint size={24}/>}</span>}
    <Heading>{title}</Heading>
    {description && <p>{description}</p>}
    {children}
    {action && <div className="button-row">{action}</div>}
  </div>
}

/** @deprecated EmptyState를 쓰세요. 기존 화면 호환용. */
export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return <EmptyState title={title} headingLevel={3}>{children}</EmptyState>
}

/* ── 상태 표시 ──────────────────────────────────────────── */

export function Failure({ error, retry }: { error: unknown; retry?: () => void }) {
  if (error instanceof ApiError && error.status === 401) {
    return <EmptyState title={ko.common.loginRequired}
      action={<ButtonLink href="/login">{ko.shell.login} <ArrowRight aria-hidden="true"/></ButtonLink>}/>
  }
  return <div className="failure" role="alert"><AlertCircle aria-hidden="true"/>
    <div>{message(error)}
      {error instanceof ApiError && error.requestId && error.status >= 500 &&
        <small className="request-id">{ko.common.requestId} {error.requestId}</small>}
      {retry && <button type="button" className="text-button" onClick={retry}>{ko.common.retry}</button>}
    </div></div>
}

export function Loading({ label = ko.common.loading }: { label?: string }) {
  return <div className="loading" role="status"><LoaderCircle size={20} className="spin" aria-hidden="true"/>{label}</div>
}

export function StatusChip({ status }: { status: Status }) {
  return <span className={"status status-" + status}>{statusLabel[status]}</span>
}

/* ── 훅·필터 ────────────────────────────────────────────── */

/** Warns before leaving the page while a form has unsaved changes. */
export function useUnsavedWarning(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return
    const handler = (event: BeforeUnloadEvent) => { event.preventDefault() }
    window.addEventListener("beforeunload", handler)
    return () => window.removeEventListener("beforeunload", handler)
  }, [dirty])
  return () => !dirty || window.confirm(ko.common.leaveConfirm)
}

export function PetFilter({ pets, value, onChange, label = ko.common.pet, all = ko.common.allPets }: {
  pets: { id: string; name: string; deleting?: boolean }[]; value: string; onChange: (value: string) => void; label?: string; all?: string | null;
}) {
  return <label>{label}<select aria-label={label + " 선택"} value={value} onChange={event => onChange(event.target.value)}>
    {all !== null && <option value="">{all}</option>}
    {pets.filter(pet => !pet.deleting).map(pet => <option key={pet.id} value={pet.id}>{pet.name}</option>)}
  </select></label>
}
