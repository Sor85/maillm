import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Docker 镜像只复制 .next/standalone 中追踪到的运行时文件
  output: "standalone",
  // 开发服务从局域网 IP 访问时放行 HMR 等开发资源，否则页面脚本加载被拦截、停在加载中
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*"],
  // playwright-core 运行时读取 browsers.json 等非 JS 文件，文件追踪会漏掉，整包带上
  outputFileTracingIncludes: {
    "/**": ["./node_modules/.pnpm/playwright-core@*/node_modules/playwright-core/**/*"],
  },
  cacheComponents: true,
  partialPrefetching: true,
  // IMAP/SMTP 与邮件解析依赖 Node 的 net/tls/stream，不参与打包
  serverExternalPackages: ["imapflow", "mailparser", "nodemailer"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
