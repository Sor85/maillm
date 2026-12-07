/** IMAP / SMTP 连接错误的中文说明。 */
export interface ConnectionHint {
  /** 线路旁的短标签，例如「认证失败」 */
  label: string
  /** 错误说明标题 */
  title: string
  /** 处理建议 */
  fix: string
}

/**
 * 把服务器返回的原始错误归类为中文说明；无法归类时返回通用说明。
 * providerHint 为服务商预设里的开通提示，认证失败时优先展示，比通用建议更具体。
 */
export function connectionHint(raw: string, providerHint?: string): ConnectionHint {
  const s = raw.toLowerCase()
  if (/auth|credential|login fail|password|535|534|username/.test(s)) {
    return {
      label: "认证失败",
      title: "账号或密码未通过验证",
      fix: providerHint ?? "多数邮箱需要使用授权码或应用专用密码，网页登录密码无法用于 IMAP / SMTP。",
    }
  }
  if (/enotfound|eai_again|getaddrinfo/.test(s)) {
    return { label: "地址无效", title: "找不到服务器地址", fix: "检查服务器域名是否拼写正确。" }
  }
  if (/econnrefused/.test(s)) {
    return { label: "连接被拒", title: "服务器拒绝连接", fix: "检查端口是否正确，常用端口为 IMAP 993、SMTP 465 或 587。" }
  }
  if (/timeout|timed out|etimedout/.test(s)) {
    return { label: "连接超时", title: "连接超时", fix: "检查网络、端口与 SSL 设置，部分网络会屏蔽邮件端口。" }
  }
  if (/ssl|tls|certificate|wrong version number|socket disconnected|closed unexpectedly|greeting never received/.test(s)) {
    return { label: "加密失败", title: "加密连接失败", fix: "检查端口与 SSL 开关是否匹配：993 / 465 开启 SSL，587 关闭 SSL。" }
  }
  return { label: "连接失败", title: "连接失败", fix: "查看下方服务器返回的原始信息。" }
}
