import type { Metadata, Viewport } from "next";
import { Archivo, Golos_Text } from "next/font/google";
import "./globals.css";

const archivo = Archivo({ variable: "--f-display", subsets: ["latin", "latin-ext"], axes: ["wdth"] });
const golos = Golos_Text({ variable: "--f-ui", subsets: ["latin", "latin-ext", "cyrillic"] });

export const metadata: Metadata = {
  title: "Me'mor — biznesingiz uchun tizim quradi",
  description: "Biznesingizni aytib bering. Me'mor uning boshqaruv tizimini quradi va internetga joylaydi.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#14336B" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="uz" className={`${archivo.variable} ${golos.variable}`}>
      <body>{children}</body>
    </html>
  );
}
