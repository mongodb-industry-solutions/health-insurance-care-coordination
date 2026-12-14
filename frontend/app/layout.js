import { Inter, PT_Serif, Source_Code_Pro } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";

const ptSerif = PT_Serif({
  subsets: ["latin"],
  weight: ["400", "700"],
  style: ["normal", "italic"],
  variable: "--font-pt-serif",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

// Identifiers and JSON on the "Behind the scenes" page.
const sourceCodePro = Source_Code_Pro({
  subsets: ["latin"],
  weight: ["400", "600"],
  variable: "--font-code",
  display: "swap",
});

export const metadata = {
  title: "Leafy Health Insurance Platform",
  description:
    "Agentic care coordination and prior authorization demo for health insurance.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${ptSerif.variable} ${inter.variable} ${sourceCodePro.variable}`}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
