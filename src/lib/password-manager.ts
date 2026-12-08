/**
 * 密码管理器（Bitwarden / 1Password / LastPass）的忽略标记。
 * 站内输入框默认带上，避免 API Key、邮箱授权码、搜索框等被识别为登录表单而弹出保存或填充；
 * 只有本站访问密码的输入框（PasswordInput）显式放开。
 */
export const NO_PASSWORD_MANAGER = {
  "data-bwignore": true,
  "data-1p-ignore": true,
  "data-lpignore": "true",
} as const

/** 覆盖默认忽略标记，让密码管理器正常识别本站登录凭据 */
export const ALLOW_PASSWORD_MANAGER = {
  "data-bwignore": undefined,
  "data-1p-ignore": undefined,
  "data-lpignore": undefined,
} as const
