export default function manifest() {
  return {
    name: "Trip Together",
    short_name: "Trip Together",
    id: "/",
    scope: "/",
    lang: "ko",
    categories: ["travel", "lifestyle"],
    description: "동행자와 일정, 짐싸기, 경비를 함께 관리하세요.",
    shortcuts: [
      { name: "오프라인 티켓", url: "/tickets.html" },
      { name: "알림함", url: "/?open=inbox" },
    ],
    start_url: "/",
    display: "standalone",
    theme_color: "#fff6fa",
    background_color: "#fff6fa",
    icons: [192, 512].map((s) => ({
      src: "/icon" + s + ".png",
      sizes: s + "x" + s,
      type: "image/png",
    })),
  };
}
