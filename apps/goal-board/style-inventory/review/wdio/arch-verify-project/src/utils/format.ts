import type { Todo } from "../store";

export function formatTodo(todo: Todo): string {
  return `[${todo.done ? "x" : " "}] ${todo.id}. ${todo.text}`;
}
