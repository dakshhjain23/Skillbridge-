import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  // Other pages can set their own title, e.g. "Projects",
  // and the browser tab will show "Projects | SkillBridge".
  title: {
    template: "%s | SkillBridge",
    default: "SkillBridge – Hire skilled freelancers, smartly matched",
  },
  description:
    "SkillBridge connects clients with freelancers. Post a project and see the best-matched talent based on skills, experience and budget.",
};

// The root layout wraps every page: navbar on top, page content in the
// middle, footer at the bottom.
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <Navbar />
        <main className="flex-1">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
