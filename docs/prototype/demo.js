// Static copy of prototype/src/components/walk-demo.tsx for GitHub Pages.
// The app page and the media-wall page talk over a BroadcastChannel in the same browser.
export const scenes = {
  ready: { title: "산책을 준비해요", image: null },
  arrival: { title: "산책의 시작", image: { src: "images/hero.webp", alt: "숲길 끝에 앉아 뒤를 돌아보는 강아지 삽화" } },
  walking: { title: "함께 걷기", image: { src: "images/good-full.webp", alt: "무늬가 보이는 반려견 전신 사진" } },
  farewell: { title: "마지막 인사", image: { src: "images/good-front.webp", alt: "얼굴과 귀가 잘 보이는 반려견 정면 사진" } },
  done: { title: "산책을 마쳤어요", image: null },
}

export const steps = {
  ready: { title: "마지막 산책을 준비해요", body: "현장에서는 미디어월 앞을 걸으며 반려동물과의 마지막 산책을 마무리해요.", action: "입장 체험", next: "arrival" },
  arrival: { title: "미디어월 앞에 도착했어요", body: "준비가 되면 화면을 따라 걷기 시작해요.", action: "산책 시작", next: "walking" },
  walking: { title: "함께 걷는 시간", body: "현장에서는 미디어월 앞을 걸어요. 이 체험에서는 버튼으로 장면을 바꿀 수 있어요.", action: "마지막 인사로", next: "farewell" },
  farewell: { title: "마지막 인사", body: "원하는 만큼 머무른 뒤 산책을 마무리할 수 있어요.", action: "산책 마무리", next: "done" },
}

export const channelName = session => "last-walk-demo:" + session

export function renderScene(figure, scene) {
  const { title, image } = scenes[scene]
  const img = figure.querySelector("img")
  const caption = figure.querySelector("figcaption")
  img.hidden = !image
  if (image) { img.src = image.src; img.alt = image.alt }
  else img.removeAttribute("src")
  caption.classList.toggle("has-photo", Boolean(image))
  caption.querySelector("strong").textContent = title
}
