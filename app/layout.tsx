import "./wardrobe.css";
import "leaflet/dist/leaflet.css";
import "./alpha.css";
import "./planner.css";
import "./group.css";
import "./mobile.css";
import "./admin.css";
import "./overview.css";
import { Runtime } from "./mobile";
export const metadata = {
  title: "Trip Together · 함께 만드는 여행",
  description: "함께 쓰는 여행 다이어리",
  appleWebApp: { capable: true, title: "Trip Together" },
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
      <body>
        <Runtime />
        {children}
      </body>
    </html>
  );
}
