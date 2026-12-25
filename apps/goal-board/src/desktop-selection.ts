export async function chooseProjectDirectory(): Promise<string | null> {
  if (import.meta.env.MODE === "ui-harness") {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<string | null>("ui_harness_project_directory");
  }
  const { open } = await import("@tauri-apps/plugin-dialog");
  const directory = await open({ directory: true, multiple: false, title: "Add folder" });
  return typeof directory === "string" ? directory : null;
}
