import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { harnessRoot } from "../support/workspace.mjs";
export const artifactsRoot = join(harnessRoot,".artifacts","sessions");
export const activeFile = join(artifactsRoot,"active.json");
export const readJson = async file => JSON.parse(await readFile(file,"utf8"));
export const sessionName = "lg";
