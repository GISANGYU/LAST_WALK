import { Login } from "@/components/login"

export const metadata = { title: "로그인" }

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  return <Login invalidLink={(await searchParams).error === "link"}/>
}
