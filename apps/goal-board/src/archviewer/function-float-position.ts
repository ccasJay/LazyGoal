/** 函数窗口以可见视口的像素为坐标；拖动和缩放都保留完整标题栏。 */
export function clampFunctionWindow(point: { x: number; y: number }, width: number, height: number, viewport: { width: number; height: number }) {
  const margin = 8;
  return { x: Math.min(Math.max(margin, point.x), Math.max(margin, viewport.width - width - margin)),
    y: Math.min(Math.max(margin, point.y), Math.max(margin, viewport.height - height - margin)) };
}
