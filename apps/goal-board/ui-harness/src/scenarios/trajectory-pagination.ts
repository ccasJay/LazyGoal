import type { Page } from "@playwright/test";
import type {
  BrowserTrajectoryEntry,
  BrowserTrajectoryPage,
} from "../../../../../packages/web-contracts/src/index";
import type { FixtureScenario } from "../fixture-types";
import { trajectoryScenario } from "./trajectory-scenarios";

/** 轨迹分页端点路径；精确匹配以避开 runs、timeline 与事件详情端点。 */
export const TRAJECTORY_PAGE_PATH = "/api/goals/goal-trajectory-audit/trajectory";

/** 轨迹场景的 Goal 标识。 */
export const TRAJECTORY_PAGED_GOAL_ID = "goal-trajectory-audit";

/** 分页轨迹场景的提交事件总数。 */
const TOTAL = 6;

/** 构造一条已提交事件；奇偶序号只用两种事件类型，足够渲染行与详情。 */
function trajectoryEvent(sequence: number): BrowserTrajectoryEntry {
  const lifecycle = sequence % 2 === 1;
  return {
    eventId: `evt-${sequence}`,
    sequence,
    occurredAt: `2026-01-01T10:00:0${sequence}.000Z`,
    eventType: lifecycle ? "run_started" : "model_request",
    category: lifecycle ? "lifecycle" : "decision",
    title: lifecycle ? "Run started" : "Model request",
    preview: `Event ${sequence}`,
    previewTruncated: false,
  };
}

/**
 * 构造六条已提交事件中的一页。
 *
 * @param first - 该页首条事件的序号。
 * @param last - 该页末条事件的序号。
 * @returns 带前后游标的轨迹页；首尾页对应的游标为 `null`。
 */
export function pagedTrajectoryPage(first: number, last: number): BrowserTrajectoryPage {
  return {
    goalId: TRAJECTORY_PAGED_GOAL_ID,
    run: { runId: "run-audit-1", status: "completed", current: true, committedThroughSequence: TOTAL },
    entries: Array.from({ length: last - first + 1 }, (_, index) => trajectoryEvent(first + index)),
    total: TOTAL,
    committedCount: TOTAL,
    committedThroughSequence: TOTAL,
    previousCursor: first === 1 ? null : `page-before-${first}`,
    nextCursor: last === TOTAL ? null : `page-after-${last}`,
    locatedSequence: null,
  };
}

/** 以最早一页开场、共三页可前后翻页的轨迹场景。 */
export const trajectoryPagedScenario: FixtureScenario = {
  ...trajectoryScenario,
  id: "trajectory-paged",
  description: "Goal whose trajectory is split into three adjacent pages",
  trajectories: { [TRAJECTORY_PAGED_GOAL_ID]: { data: pagedTrajectoryPage(1, 2) } },
};

/** 游标到页面范围的映射；从中间页同时向两个方向翻页。 */
const CURSOR_PAGES: Readonly<Record<string, readonly [number, number]>> = {
  "page-after-2": [3, 4],
  "page-after-4": [5, 6],
  "page-before-5": [3, 4],
  "page-before-3": [1, 2],
};

/** 已安装的轨迹分页路由。 */
export interface TrajectoryPagingRoute {
  /** 按到达顺序记录的轨迹页请求。 */
  readonly requests: readonly URL[];
}

/**
 * 按游标返回相邻轨迹页，并记录收到的请求。
 *
 * @remarks
 * 只拦截 `/trajectory` 本身；`trajectory/runs`、`timeline` 与事件详情仍由 Fixture 服务
 * 返回。未知游标回退到最新一页，避免测试停在空白界面。
 */
export async function installTrajectoryPaging(page: Page): Promise<TrajectoryPagingRoute> {
  const requests: URL[] = [];
  await page.route(url => url.pathname === TRAJECTORY_PAGE_PATH, async route => {
    const request = new URL(route.request().url());
    requests.push(request);
    const cursor = request.searchParams.get("cursor");
    const range = cursor === null ? undefined : CURSOR_PAGES[cursor];
    const [first, last] = range ?? [5, 6];
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(pagedTrajectoryPage(first, last)),
    });
  });
  return { requests };
}
