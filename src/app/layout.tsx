import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { AppRail } from "@/components/shell/app-rail";
import { Providers } from "@/components/shell/providers";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "MailLM · AI 邮箱聚合",
  description: "聚合多个邮箱，AI 摘要、来源识别、一键退订与智能回复",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="zh-CN"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="h-full overflow-hidden bg-sidebar text-[14px] leading-[1.55]">
        <Providers>
          <div className="flex h-full">
            <AppRail />
            <main className="flex min-w-0 flex-1 flex-col py-2 pr-2">
              <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl bg-background shadow-[var(--panel-shadow)] ring-1 ring-border">
                {children}
              </div>
            </main>
          </div>
        </Providers>
      </body>
    </html>
  );
}
