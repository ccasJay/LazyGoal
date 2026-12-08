import type { Todo } from "../store";

export function isDone(todo: Todo): boolean {
  return todo.done;
}
