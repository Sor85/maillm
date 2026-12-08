import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Providers } from "@/components/shell/providers";
import { GLASS_INIT_SCRIPT } from "@/lib/glass";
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
      <head>
        <script dangerouslySetInnerHTML={{ __html: GLASS_INIT_SCRIPT }} />
      </head>
      <body className="h-full overflow-hidden bg-sidebar text-[14px] leading-[1.55]">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
