import { handle, json } from "@/lib/api"
import { DEFAULT_SYNC } from "@/lib/settings"

/** 新邮箱的默认同步间隔与数量（来自环境变量），添加邮箱弹窗用作初始值。 */
export const GET = handle(async () => json(DEFAULT_SYNC))
