import { promises as fs } from "node:fs";

/** 文件/目录是否存在 */
export async function exists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}
