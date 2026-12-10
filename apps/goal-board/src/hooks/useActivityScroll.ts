import { useCallback, useLayoutEffect, useRef, useState } from "react";
import type { MouseEvent, UIEvent, WheelEvent } from "react";
import {
  captureAnchor,
  resolveAnchorScrollTop,
  resolveFollowing,
  type ActivityAnchor,
} from "../activity-page-window";

/** 距顶部该距离内请求更早的 Activity 记录。 */
const LOAD_EARLIER_THRESHOLD_PX = 80;

/**
 * 时间线滚动事件的接线。
 *
 * @remarks
 * 三个事件共用同一次锚点采集；各自保留原有触发条件：主动滚出底部阈值后暂停跟随，展开前
 * 先记住阅读位置，暂停跟随后靠近顶部才请求更早记录。
 *
 * @example
 * ```tsx
 * <div ref={scroll.ref} {...scroll.handlers} />
 * ```
 */
export interface ActivityScrollHandlers {
  readonly onWheel: (event: WheelEvent<HTMLDivElement>) => void;
  readonly onScroll: (event: UIEvent<HTMLDivElement>) => void;
  readonly onClickCapture: (event: MouseEvent<HTMLDivElement>) => void;
}

/**
 * Activity 时间线的滚动控制。
 *
 * @remarks
 * 阅读锚点、程序滚动标记与恢复入口都在本 Hook 内；跟随状态、未读数与分页窗口仍由
 * 会话状态持有。`scrollToBottom` 只改变浏览器滚动位置，不改变跟随状态。
 *
 * @example
 * ```tsx
 * const scroll = useActivityScroll({ following, setFollowing, olderAvailable, loadEarlier, layout });
 * ```
 */
export interface ActivityScroll {
  /** 绑定到时间线容器的元素引用。 */
  readonly ref: (element: HTMLDivElement | null) => void;
  /** 接到时间线容器上的滚动事件处理。 */
  readonly handlers: ActivityScrollHandlers;
  /** 直接滚动到当前时间线底部。 */
  readonly scrollToBottom: () => void;
}

/**
 * 滚动容器在某一时刻的几何度量。
 *
 * @example
 * ```ts
 * const metrics: ScrollMetrics = { scrollHeight: 1600, scrollTop: 1000, clientHeight: 600 };
 * ```
 */
export interface ScrollMetrics {
  readonly scrollHeight: number;
  readonly scrollTop: number;
  readonly clientHeight: number;
  readonly clientWidth?: number;
}

/**
 * 本次滚动对跟随、锚点与续读的影响；`undefined` 表示程序滚动、视口变化或跟随期被动布局收缩，跳过用户意图判断。
 *
 * @example
 * ```ts
 * const outcome: ScrollOutcome = { following: false, remember: true, loadEarlier: false };
 * ```
 */
export interface ScrollOutcome {
  readonly following: boolean;
  readonly remember: boolean;
  readonly loadEarlier: boolean;
}

/**
 * 绑定 Activity 时间线的滚动行为。
 *
 * @remarks
 * React 布局更新与 `ResizeObserver`（同时观测滚动容器与时间线内容）走同一个恢复入口：
 * 跟随时滚到底部，浏览历史时按稳定项身份与项内偏移恢复，锚点消失时保留当前位置。
 * 程序滚动与跟随期布局收缩产生的被动滚动跳过用户意图判断，避免任务完成自动收起或
 * 底部输入区恢复高度时打断自动跟随。
 *
 * @param options - 当前跟随状态、分页事实与布局身份。
 * @returns 容器引用、事件处理与滚动到底部的方法。
 * @example
 * ```tsx
 * const scroll = useActivityScroll(options);
 * ```
 */
export function useActivityScroll({
  following,
  setFollowing,
  olderAvailable,
  loadEarlier,
  layout,
}: {
  /** 当前是否自动跟随最新内容。 */
  readonly following: boolean;
  /** 更新跟随状态。 */
  readonly setFollowing: (following: boolean) => void;
  /** 当前窗口之前是否仍有可读取的记录。 */
  readonly olderAvailable: boolean;
  /** 读取更早一页记录。 */
  readonly loadEarlier: () => void;
  /** 布局身份；变化时重新执行滚动恢复。 */
  readonly layout: unknown;
}): ActivityScroll {
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  const anchor = useRef<ActivityAnchor | undefined>(undefined);
  const programmaticTop = useRef<number | undefined>(undefined);
  const previousMetrics = useRef<ScrollMetrics>({ scrollHeight: 0, scrollTop: 0, clientHeight: 0 });

  const restore = useCallback(() => {
    // 同一 Activity 在隐藏区域仍挂载；零宽高不是阅读位置。
    if (element === null || element.clientWidth === 0 || element.clientHeight === 0) return;
    const previous = previousMetrics.current;
    const landing = restoreScrollPosition(element, anchor.current, following);
    const current = readScrollMetrics(element);
    previousMetrics.current = current;
    // 宽度重排可能先由浏览器钳位，程序无需再移动；即便如此也不能把这次 scroll 认成用户操作。
    if (landing !== undefined || viewportResized(current, previous)) programmaticTop.current = current.scrollTop;
  }, [element, following]);

  useLayoutEffect(() => {
    restore();
    if (element === null) return;
    const observer = new ResizeObserver(restore);
    observer.observe(element);
    const feed = element.querySelector(".session-timeline-feed");
    if (feed !== null) observer.observe(feed);
    return () => observer.disconnect();
  }, [element, layout, restore]);

  const onWheel = useCallback((event: WheelEvent<HTMLDivElement>) => {
    handleWheel(event, anchor, setFollowing);
  }, [setFollowing]);

  const onScroll = useCallback((event: UIEvent<HTMLDivElement>) => {
    handleScroll(
      event,
      { previousMetrics, programmaticTop, anchor },
      following,
      olderAvailable,
      setFollowing,
      loadEarlier,
      restore,
    );
  }, [following, loadEarlier, olderAvailable, restore, setFollowing]);

  const onClickCapture = useCallback((event: MouseEvent<HTMLDivElement>) => {
    handleReadingPositionClick(event, anchor, setFollowing);
  }, [setFollowing]);

  const scrollToBottom = useCallback(() => {
    if (element !== null) {
      element.scrollTop = element.scrollHeight;
      programmaticTop.current = element.scrollTop;
    }
  }, [element]);

  return {
    ref: setElement,
    handlers: { onWheel, onScroll, onClickCapture },
    scrollToBottom,
  };
}

/** 当前阅读锚点的可变持有者。 */
interface AnchorRef {
  current: ActivityAnchor | undefined;
}

/** 滚动处理需要读写的可变状态。 */
interface ScrollRefs {
  readonly previousMetrics: { current: ScrollMetrics };
  readonly programmaticTop: { current: number | undefined };
  readonly anchor: AnchorRef;
}

/**
 * 根据滚轮方向与当前滚动位置推导跟随状态变更。
 *
 * @remarks
 * 预计离开底部阈值的上滚暂停跟随；当滚动条已停在底部阈值内且用户继续向下滚轮时（浏览器不再
 * 触发 `scroll` 事件），显式恢复跟随以避免 `Jump to latest` 滞留。
 *
 * @param deltaY - 滚轮垂直位移；负值向上，正值向下。
 * @param metrics - 当前滚动容器的几何度量。
 * @returns 应切换的目标跟随状态；无需立即切换时返回 `undefined`。
 * @example
 * ```ts
 * resolveWheelFollow(120, { scrollHeight: 2400, scrollTop: 1800, clientHeight: 600 }); // true
 * ```
 */
export function resolveWheelFollow(deltaY: number, metrics: ScrollMetrics): boolean | undefined {
  if (deltaY < 0 && !resolveFollowing({ ...metrics, scrollTop: Math.max(0, metrics.scrollTop + deltaY) })) return false;
  if (deltaY > 0 && resolveFollowing(metrics)) return true;
  return undefined;
}

/** 上滚离开底部阈值时记住锚点，已贴底继续下滚时恢复跟随。 */
function handleWheel(event: WheelEvent<HTMLDivElement>, anchor: AnchorRef, setFollowing: (following: boolean) => void): void {
  const element = event.currentTarget;
  const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? element.clientHeight : 1;
  const next = resolveWheelFollow(event.deltaY * scale, readScrollMetrics(element));
  if (next === undefined) return;
  if (!next) anchor.current = rememberAnchor(event.currentTarget);
  setFollowing(next);
}

/** 按滚动意图更新跟随、锚点，并在靠近顶部时请求更早记录。 */
function handleScroll(
  event: UIEvent<HTMLDivElement>,
  refs: ScrollRefs,
  currentlyFollowing: boolean,
  olderAvailable: boolean,
  setFollowing: (following: boolean) => void,
  loadEarlier: () => void,
  restore: () => void,
): void {
  const target = event.currentTarget;
  if (!target.clientWidth || !target.clientHeight) return;
  const metrics = readScrollMetrics(target);
  const previous = refs.previousMetrics.current;
  const outcome = resolveScrollOutcome(
    metrics,
    previous,
    refs.programmaticTop.current,
    currentlyFollowing,
    olderAvailable,
  );
  refs.previousMetrics.current = metrics;
  refs.programmaticTop.current = undefined;
  if (outcome === undefined) {
    if (viewportResized(metrics, previous) || (currentlyFollowing && isPassiveLayoutShift(metrics, previous))) restore();
    return;
  }
  setFollowing(outcome.following);
  if (outcome.remember) refs.anchor.current = rememberAnchor(target);
  if (outcome.loadEarlier) loadEarlier();
}

/** 展开详情前保留已有阅读锚点；只有显式读取更早记录才离开自动跟随。 */
function handleReadingPositionClick(
  event: MouseEvent<HTMLDivElement>,
  anchor: AnchorRef,
  setFollowing: (following: boolean) => void,
): void {
  if (!isReadingPositionClick(event.target)) return;
  const target = event.currentTarget;
  anchor.current = rememberAnchor(target);
  if (event.target instanceof Element && event.target.closest("[data-load-earlier]")) setFollowing(false);
}

/**
 * 解析一次滚动事件的用户意图。
 *
 * @remarks
 * 程序滚动按实际落点跳过判断；自动跟随期间由内容折叠或容器高度变化引起的被动滚动同样跳过，
 * 避免完成瞬间收起阶段或恢复输入区高度时误判为用户上滚。其余情况下主动滚出底部阈值后暂停跟随，
 * 暂停后先记住阅读位置，接近顶部且仍有更早记录时请求续读。
 *
 * @param metrics - 当前滚动容器的几何度量。
 * @param previous - 上一次记录的几何度量。
 * @param programmaticTop - 最近一次程序滚动的实际落点。
 * @param currentlyFollowing - 滚动事件触发前是否处于自动跟随状态。
 * @param olderAvailable - 当前窗口之前是否仍有可读取的历史记录。
 * @returns 需要应用的跟随与锚点变更；程序滚动、视口变化或跟随期被动布局收缩返回 `undefined`。
 * @example
 * ```ts
 * resolveScrollOutcome(
 *   { scrollHeight: 1600, scrollTop: 1000, clientHeight: 600 },
 *   { scrollHeight: 2400, scrollTop: 1800, clientHeight: 600 },
 *   undefined,
 *   true,
 *   false,
 * ); // undefined
 * ```
 */
export function resolveScrollOutcome(
  metrics: ScrollMetrics,
  previous: ScrollMetrics,
  programmaticTop: number | undefined,
  currentlyFollowing: boolean,
  olderAvailable: boolean,
): ScrollOutcome | undefined {
  if (programmaticTop !== undefined && Math.abs(metrics.scrollTop - programmaticTop) < 1) return undefined;
  if (viewportResized(metrics, previous) || (currentlyFollowing && isPassiveLayoutShift(metrics, previous))) return undefined;
  const movedUp = metrics.scrollTop < previous.scrollTop - 1;
  // 新内容增长或浏览器调整锚点不等于用户上滚。只有主动离开底部范围才暂停。
  const following = resolveFollowing(metrics) || (currentlyFollowing && !movedUp);
  return {
    following,
    remember: !following,
    loadEarlier: !following && metrics.scrollTop <= LOAD_EARLIER_THRESHOLD_PX && olderAvailable,
  };
}

/** 视口变窄或变宽时，不让浏览器的被动钳位丢掉已暂停的阅读锚点。 */
function viewportResized(metrics: ScrollMetrics, previous: ScrollMetrics): boolean {
  const widthChanged = previous.clientWidth !== undefined && previous.clientWidth > 0 && metrics.clientWidth !== undefined
    && Math.abs(metrics.clientWidth - previous.clientWidth) > 1;
  return widthChanged || (previous.clientHeight > 0 && Math.abs(metrics.clientHeight - previous.clientHeight) > 1);
}

/** 内容骤缩也不应让跟随模式误判为主动滚动。 */
function isPassiveLayoutShift(metrics: ScrollMetrics, previous: ScrollMetrics): boolean {
  return previous.scrollHeight > 0 && metrics.scrollHeight < previous.scrollHeight - 1;
}

function readScrollMetrics(element: HTMLElement): ScrollMetrics {
  return {
    scrollHeight: element.scrollHeight,
    scrollTop: element.scrollTop,
    clientHeight: element.clientHeight,
    clientWidth: element.clientWidth,
  };
}

/** 按跟随状态恢复滚动位置；返回浏览器实际落点，未移动时返回 `undefined`。 */
function restoreScrollPosition(
  element: HTMLElement,
  anchor: ActivityAnchor | undefined,
  following: boolean,
): number | undefined {
  const top = following
    ? Math.max(0, element.scrollHeight - element.clientHeight)
    : resolveAnchorScrollTop(anchor, timelineOffsets(element));
  if (top === undefined || Math.abs(element.scrollTop - top) < 1) return undefined;
  element.scrollTop = top;
  return element.scrollTop;
}

/** 判断点击是否会改变当前记录的布局。 */
function isReadingPositionClick(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest("button[aria-expanded], button[data-load-earlier]:not([aria-disabled=true])") !== null;
}

function rememberAnchor(element: HTMLElement): ActivityAnchor | undefined {
  return captureAnchor({ offsets: timelineOffsets(element), scrollTop: element.scrollTop });
}

/** 读取当前可见项的稳定身份与项内偏移；隐藏项与视口外的项仍参与计算。 */
function timelineOffsets(element: HTMLElement): ReadonlyMap<string, number> {
  const top = element.getBoundingClientRect().top;
  return new Map([...element.querySelectorAll<HTMLElement>("[data-item-id]")].map(item =>
    [item.dataset.itemId!, item.getBoundingClientRect().top - top + element.scrollTop]));
}
