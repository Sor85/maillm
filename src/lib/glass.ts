/** 顶栏毛玻璃开关的存储键与首屏脚本，服务端布局与客户端钩子共用。 */
export const GLASS_KEY = "maillm:glass"

/** 首屏渲染前执行，避免关闭毛玻璃的用户看到闪烁。 */
export const GLASS_INIT_SCRIPT = `try{if(localStorage.getItem("${GLASS_KEY}")==="off")document.documentElement.dataset.glass="off"}catch(e){}`
