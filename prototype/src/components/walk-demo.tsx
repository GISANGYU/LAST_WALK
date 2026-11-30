"use client"

import Image from "next/image"
import { useEffect, useRef, useState } from "react"
import { ArrowRight, MonitorUp } from "lucide-react"
import { illustrations, photoGuide } from "@/lib/assets"
import type { Profile } from "@/lib/contracts"
import { useData } from "./client"
import { Button, ButtonLink, StickyActionBar } from "./ui"

const scenes = {
  ready: { title: "산책을 준비해요", image: null },
  arrival: { title: "산책의 시작", image: illustrations.hero },
  walking: { title: "함께 걷기", image: photoGuide.goodFull },
  farewell: { title: "마지막 인사", image: photoGuide.goodFront },
  done: { title: "산책을 마쳤어요", image: null },
} as const
type Scene = keyof typeof scenes

const steps = {
  ready: { title: "마지막 산책을 준비해요", body: "현장에서는 미디어월 앞을 걸으며 반려동물과의 마지막 산책을 마무리해요.", action: "입장 체험", next: "arrival" },
  arrival: { title: "미디어월 앞에 도착했어요", body: "준비가 되면 화면을 따라 걷기 시작해요.", action: "산책 시작", next: "walking" },
  walking: { title: "함께 걷는 시간", body: "현장에서는 미디어월 앞을 걸어요. 이 체험에서는 버튼으로 장면을 바꿀 수 있어요.", action: "마지막 인사로", next: "farewell" },
  farewell: { title: "마지막 인사", body: "원하는 만큼 머무른 뒤 산책을 마무리할 수 있어요.", action: "산책 마무리", next: "done" },
} as const

function channelName(session: string) {
  return "last-walk-demo:" + session
}

function SceneView({ scene, wall = false }: { scene: Scene; wall?: boolean }) {
  const { title, image } = scenes[scene]
  return <figure className={"walk-scene" + (wall ? " walk-scene-full" : "")} aria-label="미디어월 장면">
    {image && <Image src={image.src} fill sizes={wall ? "100vw" : "480px"} alt={image.alt} unoptimized/>}
    <figcaption className={image ? "walk-scene-caption has-photo" : "walk-scene-caption"}>
      <span>미디어월 데모</span><strong>{title}</strong>
    </figcaption>
  </figure>
}

export function WalkController() {
  const [scene, setScene] = useState<Scene>("ready")
  const me = useData<Profile>(scene === "done" ? "/me" : null)
  const [wallStatus, setWallStatus] = useState<"idle" | "opening" | "ready">("idle")
  const currentScene = useRef<Scene>("ready")
  const connection = useRef<{ id: string; channel: BroadcastChannel } | null>(null)

  useEffect(() => () => {
    connection.current?.channel.postMessage("ready")
    connection.current?.channel.close()
    connection.current = null
  },[])

  function go(next: Scene) {
    currentScene.current = next
    setScene(next)
    connection.current?.channel.postMessage(next)
  }

  function openWall() {
    if (typeof BroadcastChannel === "undefined" || !window.crypto?.randomUUID) return
    let session = connection.current
    if (!session) {
      const id = window.crypto.randomUUID()
      const channel = new BroadcastChannel(channelName(id))
      channel.onmessage = ({ data }) => {
        if (data === "wall-open") {
          setWallStatus("ready")
          channel.postMessage(currentScene.current)
        }
      }
      session = { id, channel }
      connection.current = session
    }
    setWallStatus("opening")
    window.open("/walk/wall#" + session.id, "_blank", "noopener,noreferrer")
  }

  const step = scene === "done" ? null : steps[scene]
  return <div className="walk-flow">
    <header className="walk-intro">
      <p className="walk-label">현장 체험 미리보기</p>
      <h1>{step?.title ?? "산책을 마쳤어요"}</h1>
      <p>{step?.body ?? "앱에서 오늘의 산책을 나만의 추억으로 남길 수 있어요."}</p>
    </header>
    <SceneView scene={scene}/>
    <Button className="walk-open" variant="ghost" onClick={openWall}>
      <MonitorUp aria-hidden="true"/> 미디어월 창 열기
    </Button>
    <p className="walk-note" role="status">{wallStatus === "ready" ? "미디어월 데모 창이 열렸어요" :
      wallStatus === "opening" ? "창이 열리지 않으면 이 화면에서 그대로 진행할 수 있어요" :
      "같은 브라우저에서 두 화면을 열거나 이 화면에서만 체험할 수 있어요"}</p>
    <StickyActionBar label="산책 진행">
      {scene !== "ready" && step && <Button variant="ghost" onClick={() => go("done")}>건너뛰기</Button>}
      {step ? <Button className="walk-primary" onClick={() => go(step.next)}>{step.action}<ArrowRight aria-hidden="true"/></Button> :
        me.data ? <ButtonLink className="walk-primary" href="/memories/new">추억 남기기<ArrowRight aria-hidden="true"/></ButtonLink> :
          me.error ? <ButtonLink className="walk-primary" href="/login">로그인하고 추억 남기기<ArrowRight aria-hidden="true"/></ButtonLink> :
            <Button className="walk-primary" disabled>계정 확인 중</Button>}
    </StickyActionBar>
  </div>
}

export function WalkWall() {
  const [scene, setScene] = useState<Scene>("ready")
  useEffect(() => {
    const id = location.hash.slice(1)
    if (!/^[a-f0-9-]{36}$/i.test(id) || typeof BroadcastChannel === "undefined") return
    const channel = new BroadcastChannel(channelName(id))
    channel.onmessage = ({ data }) => {
      if (typeof data === "string" && Object.hasOwn(scenes,data)) setScene(data as Scene)
    }
    channel.postMessage("wall-open")
    return () => channel.close()
  },[])
  return <SceneView scene={scene} wall/>
}
