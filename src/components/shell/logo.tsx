/**
 * MailLM 标识：墨色圆角方块内，一笔画出的 “M” 同时是信封的两侧与封舌；
 * 右上角的紫色圆点代表 AI，也是“新邮件”提示点。实色、无渐变，浅深色主题下都成立。
 * 浏览器标签页图标 src/app/icon.svg 是同一图形（颜色写死为主题色），改动时需同步。
 */
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-label="MailLM" role="img">
      <rect width="32" height="32" rx="9" fill="var(--primary)" />
      <path
        d="M8.5 22.5V11.2a.7.7 0 0 1 1.1-.6L16 15.6l6.4-5a.7.7 0 0 1 1.1.6v11.3"
        fill="none"
        stroke="var(--primary-foreground)"
        strokeWidth={2.4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="24" cy="8" r="4.2" fill="var(--primary)" />
      <circle cx="24" cy="8" r="2.7" fill="var(--ai)" />
    </svg>
  )
}
