import "./globals.css";
export const metadata = {
  title: "Taiwan Together · 우리 둘의 대만 여행",
  description: "타이베이 3박 4일, 함께 쓰는 여행 다이어리",
  appleWebApp: { capable: true, title: "Taiwan" },
  icons: { apple: "/icon192.png" },
};
export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#fff6fa",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
