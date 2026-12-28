export default function manifest() {
  return {
    name: "Trip Together",
    short_name: "Trip",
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
