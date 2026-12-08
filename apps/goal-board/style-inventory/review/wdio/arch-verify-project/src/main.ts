import { createStore } from "./store";
import { formatTodo } from "./utils/format";

const store = createStore();

export function main(commands: readonly string[]): string {
  if (commands[0] === "add") {
    store.add(commands.slice(1).join(" "));
    return "added";
  }
  if (commands[0] === "list") {
    return store.list().map((todo) => formatTodo(todo)).join("\n");
  }
  return "usage: todo add|list";
}
