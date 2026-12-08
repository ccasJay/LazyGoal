export interface Todo {
  readonly id: number;
  readonly text: string;
  readonly done: boolean;
}

export function createStore() {
  const todos: Todo[] = [];
  return {
    add(text: string): void {
      todos.push({ id: todos.length + 1, text, done: false });
    },
    list(): readonly Todo[] {
      return [...todos];
    },
  };
}
