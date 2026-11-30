import { ZodError } from "zod"

const errors = {
  UNAUTHENTICATED: [401, "로그인 후 이용해 주세요."],
  ACCOUNT_INACTIVE: [401, "계정 삭제가 진행 중이거나 사용할 수 없는 계정이에요."],
  FORBIDDEN: [403, "이 화면을 볼 수 있는 권한이 없어요."],
  NOT_FOUND: [404, "요청한 항목을 찾을 수 없어요."],
  ORIGIN: [403, "허용되지 않은 출처의 요청이에요."],
  INVALID: [422, "입력값을 확인해 주세요."],
  INVALID_IMAGE: [422, "정상적인 JPEG, PNG 또는 WebP 사진을 선택해 주세요."],
  INVALID_CODE: [422, "인증 코드가 올바르지 않거나 만료됐어요."],
  MEMORY_EMPTY: [422, "본문이나 사진 중 하나는 꼭 남겨 주세요."],
  TOO_LARGE: [413, "사진의 용량이 허용 범위를 초과했어요."],
  STORAGE_LIMIT: [413, "계정의 사진 저장 공간이 부족해요. 사용하지 않는 사진을 정리해 주세요."],
  PHOTO_LIMIT: [422, "등록할 수 있는 사진 수를 초과했어요."],
  CONSENT: [422, "사진 처리 안내에 동의해 주세요."],
  CONFLICT: [409, "같은 요청 키에 다른 설정이 이미 저장되어 있어요."],
  VERSION_CONFLICT: [409, "다른 화면에서 먼저 수정됐어요. 새로고침한 뒤 다시 저장해 주세요."],
  BUSY: [409, "현재 처리 중인 작업이 있어요. 이력에서 상태를 확인해 주세요."],
  REFERENCED: [409, "다른 기록에서 사용 중이라 바로 삭제할 수 없어요."],
  QUOTA: [429, "오늘의 생성 한도에 도달했어요. 한도는 UTC 자정에 초기화돼요."],
  BUDGET: [429, "오늘의 AI 생성 예산을 모두 사용했어요. 내일 다시 시도해 주세요."],
  RATE_LIMIT: [429, "요청이 너무 잦아요. 잠시 후 다시 시도해 주세요."],
  PROVIDER_REJECTED: [502, "이미지 생성이 완료되지 않았어요. 이력에서 다시 시도할 수 있어요."],
  PROVIDER_UNKNOWN: [502, "처리 결과를 확인 중이에요. 같은 요청은 자동으로 재시도하지 않아요."],
  PAUSED: [503, "AI 생성이 운영상 잠시 중지되어 있어요. 잠시 후 다시 시도해 주세요."],
  PRICING: [503, "실제 생성에 필요한 가격표 또는 예산이 설정되지 않았어요."],
  UNAVAILABLE: [503, "서비스에 일시적으로 연결할 수 없어요."],
} as const

export type ErrorCode = keyof typeof errors

export class AppError extends Error {
  readonly code: ErrorCode
  readonly status: number
  constructor(code: ErrorCode, options?: ErrorOptions) {
    super(errors[code][1], options)
    this.code = code
    this.status = errors[code][0]
  }
}

export function databaseError(error: { message?: string; code?: string }): AppError {
  if (error.message && Object.prototype.hasOwnProperty.call(errors, error.message)) {
    return new AppError(error.message as ErrorCode)
  }
  if (error.code === "23503" || error.code === "23505") return new AppError("BUSY")
  if (error.code === "23514" || error.code === "22P02" || error.code === "22007" || error.code === "22008") {
    return new AppError("INVALID")
  }
  return new AppError("UNAVAILABLE")
}

export function publicError(error: unknown): AppError {
  if (error instanceof AppError) return error
  if (error instanceof ZodError || error instanceof SyntaxError) return new AppError("INVALID")
  return new AppError("UNAVAILABLE")
}
