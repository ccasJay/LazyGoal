const DEFAULT_TIMEOUT_MS = 10_000;

async function send(socket, method, params) {
  if (typeof socket.send === "function" && socket.pending === undefined) {
    return socket.send(method, params);
  }
  const id = ++socket.nextId;
  return new Promise((resolve, reject) => {
    socket.pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
}

async function evaluate(socket, expression) {
  const result = await send(socket, "Runtime.evaluate", { expression, returnByValue: true });
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
  }
  return result.result.value;
}

async function waitFor(socket, expression, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    if (await evaluate(socket, expression)) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`Timed out waiting for browser expression: ${expression}`);
}

/**
 * Opens the Goal search dialog and filters it to a saved Goal.
 *
 * @param socket - Active CDP socket; `nextId` and `pending` are shared with the caller's CDP helper.
 * @param title - Goal title or intent fragment shown in the search result.
 * @throws The search control, input, or matching result does not become available in time.
 */
export async function searchGoal(socket, title) {
  const label = JSON.stringify(title);
  await waitFor(socket, `(() => {
    const buttons = [...document.querySelectorAll('button[aria-label="Search goals"], button[aria-label="Search all goals"]')];
    return buttons.some(button => button.checkVisibility() && !button.disabled);
  })()`);
  await evaluate(socket, `(() => {
    const buttons = [...document.querySelectorAll('button[aria-label="Search goals"], button[aria-label="Search all goals"]')];
    const button = buttons.find(node => node.checkVisibility() && !node.disabled);
    if (button === undefined) return false;
    button.click();
    return true;
  })()`);
  await waitFor(socket, `document.querySelector('.goal-search-dialog input[aria-label="Search saved goals"]') !== null`);
  await evaluate(socket, `(() => {
    const input = document.querySelector('.goal-search-dialog input[aria-label="Search saved goals"]');
    if (input === null) return false;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, ${label});
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await waitFor(socket, `(() => {
    const options = [...document.querySelectorAll('.goal-search-dialog [role="option"]')];
    return options.some(option => [...option.querySelectorAll('[title]')].some(node => node.getAttribute('title') === ${label}))
      || options.some(option => option.innerText.includes(${label}));
  })()`);
}

/**
 * Selects the currently visible search result and waits for its session.
 *
 * @param socket - Active CDP socket.
 * @param title - Goal title or intent fragment shown in the search result.
 * @throws The result cannot be clicked or the session does not open.
 */
export async function selectSearchGoal(socket, title) {
  const label = JSON.stringify(title);
  await evaluate(socket, `(() => {
    const options = [...document.querySelectorAll('.goal-search-dialog [role="option"]')];
    const exact = options.find(option => [...option.querySelectorAll('[title]')].some(node => node.getAttribute('title') === ${label}));
    const option = exact ?? options.find(node => node.innerText.includes(${label}));
    if (option === undefined) return false;
    option.click();
    return true;
  })()`);
  await waitFor(socket, `document.querySelector('.session') !== null && document.querySelector('.breadcrumb-current')?.innerText.includes(${label})`);
}

/**
 * Opens a saved Goal through the workspace search entry.
 *
 * @param socket - Active CDP socket; `nextId` and `pending` are shared with the caller's CDP helper.
 * @param title - Goal title or intent fragment shown in the search result.
 * @throws The search control, matching result, or session does not become available in time.
 */
export async function openGoalBySearch(socket, title) {
  await searchGoal(socket, title);
  await selectSearchGoal(socket, title);
}
