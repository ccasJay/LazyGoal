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
 * 三个事件共用同一次锚点采集；各自保留原有触发条件：小幅上滚立即暂停跟随，展开前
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
  /** 平滑滚动到当前时间线底部。 */
  readonly scrollToBottom: () => void;
}

/**
 * 绑定 Activity 时间线的滚动行为。
 *
 * @remarks
 * React 布局更新与 `ResizeObserver` 走同一个恢复入口：跟随时滚到底部，浏览历史时按
 * 稳定项身份与项内偏移恢复，锚点消失时保留当前位置。程序滚动记录浏览器实际落点，
 * 对应的滚动事件跳过用户意图判断，因此不会误触发更早记录的读取。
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
  const previousScrollTop = useRef(0);

  const restore = useCallback(() => {
    if (element === null) return;
    const landing = restoreScrollPosition(element, anchor.current, following);
    if (landing === undefined) return;
    programmaticTop.current = landing;
    previousScrollTop.current = landing;
  }, [element, following]);

  useLayoutEffect(() => {
    restore();
    if (element === null) return;
    const observer = new ResizeObserver(restore);
    const feed = element.querySelector(".session-timeline-feed");
    if (feed !== null) observer.observe(feed);
    return () => observer.disconnect();
  }, [element, layout, restore]);

  const onWheel = useCallback((event: WheelEvent<HTMLDivElement>) => {
    handleWheel(event, anchor, setFollowing);
  }, [setFollowing]);

  const onScroll = useCallback((event: UIEvent<HTMLDivElement>) => {
    handleScroll(event, { previousTop: previousScrollTop, programmaticTop, anchor }, olderAvailable, setFollowing, loadEarlier);
  }, [loadEarlier, olderAvailable, setFollowing]);

  const onClickCapture = useCallback((event: MouseEvent<HTMLDivElement>) => {
    handleExpandClick(event, anchor, setFollowing);
  }, [setFollowing]);

  const scrollToBottom = useCallback(() => {
    element?.scrollTo({ top: element.scrollHeight, behavior: "smooth" });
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
  readonly previousTop: { current: number };
  readonly programmaticTop: { current: number | undefined };
  readonly anchor: AnchorRef;
}

/** 上滚立即暂停跟随，并记住当前的阅读位置。 */
function handleWheel(event: WheelEvent<HTMLDivElement>, anchor: AnchorRef, setFollowing: (following: boolean) => void): void {
  if (event.deltaY >= 0) return;
  anchor.current = rememberAnchor(event.currentTarget);
  setFollowing(false);
}

/** 按滚动意图更新跟随、锚点，并在靠近顶部时请求更早记录。 */
function handleScroll(
  event: UIEvent<HTMLDivElement>,
  refs: ScrollRefs,
  olderAvailable: boolean,
  setFollowing: (following: boolean) => void,
  loadEarlier: () => void,
): void {
  const target = event.currentTarget;
  const outcome = resolveScrollOutcome(target, refs.previousTop.current, refs.programmaticTop.current, olderAvailable);
  refs.previousTop.current = target.scrollTop;
  refs.programmaticTop.current = undefined;
  if (outcome === undefined) return;
  setFollowing(outcome.following);
  if (outcome.remember) refs.anchor.current = rememberAnchor(target);
  if (outcome.loadEarlier) loadEarlier();
}

/** 展开或折叠前先记住阅读位置，并把滚动状态切到浏览历史。 */
function handleExpandClick(
  event: MouseEvent<HTMLDivElement>,
  anchor: AnchorRef,
  setFollowing: (following: boolean) => void,
): void {
  if (!isExpandToggleClick(event.target)) return;
  const target = event.currentTarget;
  anchor.current = rememberAnchor(target);
  if (target.scrollHeight > target.clientHeight) setFollowing(false);
}

/** 本次滚动对跟随、锚点与续读的影响；`undefined` 表示程序滚动，跳过用户意图判断。 */
interface ScrollOutcome {
  readonly following: boolean;
  readonly remember: boolean;
  readonly loadEarlier: boolean;
}

/**
 * 解析一次滚动事件的用户意图。
 *
 * @remarks
 * 程序滚动按实际落点跳过判断；否则小幅上滚立即暂停跟随，暂停后先记住阅读位置，
 * 接近顶部且仍有更早记录时请求续读。
 */
function resolveScrollOutcome(
  metrics: { readonly scrollHeight: number; readonly scrollTop: number; readonly clientHeight: number },
  previousTop: number,
  programmaticTop: number | undefined,
  olderAvailable: boolean,
): ScrollOutcome | undefined {
  if (programmaticTop !== undefined && Math.abs(metrics.scrollTop - programmaticTop) < 1) return undefined;
  const movedUp = metrics.scrollTop < previousTop - 1;
  const following = !movedUp && resolveFollowing(metrics);
  return {
    following,
    remember: !following,
    loadEarlier: !following && metrics.scrollTop <= LOAD_EARLIER_THRESHOLD_PX && olderAvailable,
  };
}

/** 按跟随状态恢复滚动位置；返回浏览器实际落点，未移动时返回 `undefined`。 */
function restoreScrollPosition(
  element: HTMLElement,
  anchor: ActivityAnchor | undefined,
  following: boolean,
): number | undefined {
  const top = following ? element.scrollHeight : resolveAnchorScrollTop(anchor, timelineOffsets(element));
  if (top === undefined || Math.abs(element.scrollTop - top) < 1) return undefined;
  element.scrollTop = top;
  return element.scrollTop;
}

/** 判断点击是否发生在可展开控件上。 */
function isExpandToggleClick(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest("button[aria-expanded]") !== null;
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
