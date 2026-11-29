"use client"

import { useCallback, useEffect, useState, useSyncExternalStore } from "react"

export class ApiError extends Error {
  constructor(readonly code: string, message: string, readonly status: number, readonly requestId?: string) {
    super(message)
  }
}

export async function api<T>(path: string, method = "GET", body?: object, signal?: AbortSignal): Promise<T> {
  const response = await fetch("/api" + path,{
    method, signal, cache:"no-store",
    ...(body instanceof FormData ? { body } : body ? {
      body:JSON.stringify(body), headers:{ "Content-Type":"application/json" },
    } : {}),
  }).catch(error => {
    if (signal?.aborted) throw error
    throw new ApiError("NETWORK", "연결이 끊겼어요. 잠시 후 다시 시도해 주세요.", 503)
  })
  if (response.status === 204) return undefined as T
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) throw new ApiError(payload.error?.code || "NETWORK",
    payload.error?.message || "연결을 확인한 뒤 다시 시도해 주세요.", response.status,payload.error?.requestId)
  return payload.data as T
}

export function useData<T>(path: string | null) {
  const [state,setState] = useState<{ path: string | null; data?: T; error?: unknown }>({ path })
  const [revision,setRevision] = useState(0)
  const refresh = useCallback(() => setRevision(value => value + 1), [])
  useEffect(() => {
    if (path === null) return
    const controller = new AbortController()
    api<T>(path,"GET",undefined,controller.signal).then(
      data => { if (!controller.signal.aborted) setState({ path,data }) },
      error => { if (!controller.signal.aborted) setState({ path,error }) },
    )
    return () => controller.abort()
  },[path,revision])
  return state.path === path ? { ...state,refresh } : { data:undefined,error:undefined,refresh }
}

export function message(error: unknown) {
  return error instanceof Error ? error.message : "잠시 후 다시 시도해 주세요."
}

export function formatDate(value: string) {
  return new Intl.DateTimeFormat("ko-KR",{ dateStyle:"medium",timeZone:"Asia/Seoul" }).format(new Date(value))
}

/** Formats a calendar date (YYYY-MM-DD) without shifting it across time zones. */
export function formatDay(value: string | null | undefined) {
  if (!value) return "날짜 미상"
  const [year, month, day] = value.split("-").map(Number)
  return year + "년 " + month + "월 " + day + "일"
}

export function formatUsd(value: string | number | null | undefined) {
  if (value === null || value === undefined || value === "") return "—"
  return "$" + Number(value).toFixed(4)
}

/** Picks the Korean particle for a name: withFinal after a final consonant (e.g. 과/와, 을/를). */
export function josa(name: string, withFinal: string, withoutFinal: string) {
  const code = name.trim().charCodeAt(name.trim().length - 1)
  const hangul = code >= 0xac00 && code <= 0xd7a3
  return name + (hangul && (code - 0xac00) % 28 !== 0 ? withFinal : withoutFinal)
}

const storageEvent = "last-walk-storage"
/** Reads a browser storage value without hydration mismatches; null on the server or when storage is blocked. */
export function useStoredValue(kind: "local" | "session", key: string) {
  const read = () => {
    try { return (kind === "local" ? localStorage : sessionStorage).getItem(key) } catch { return null }
  }
  const value = useSyncExternalStore(subscribe => {
    window.addEventListener(storageEvent, subscribe)
    window.addEventListener("storage", subscribe)
    return () => { window.removeEventListener(storageEvent, subscribe); window.removeEventListener("storage", subscribe) }
  }, read, () => null)
  const write = useCallback((next: string | null) => {
    try {
      const store = kind === "local" ? localStorage : sessionStorage
      if (next === null) store.removeItem(key)
      else store.setItem(key, next)
    } catch { /* storage can be unavailable */ }
    window.dispatchEvent(new Event(storageEvent))
  }, [kind, key])
  return [value, write] as const
}
