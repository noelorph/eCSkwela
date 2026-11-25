import "server-only";


export type DatabaseResponse<T> = { data: T | null; error: { code: string; message?: string } | null };

export function readCourseData<T>(response: DatabaseResponse<T>): T | null {
  if (response.error) throw new Error("The course information could not be loaded.");
  return response.data;
}

// These results may be written back as complete draft snapshots.
export async function readAllCourseData<T>(
  readPage: (first: number, last: number) => PromiseLike<DatabaseResponse<T[]> & { count: number | null }>,
): Promise<T[]> {
  const rows: T[] = [];
  let expectedCount: number | null = null;
  do {
    const page = await readPage(rows.length, rows.length + 499);
    const pageRows = readCourseData(page);
    if (!pageRows || page.count === null || (expectedCount !== null && expectedCount !== page.count) ||
        (!pageRows.length && rows.length < page.count) || rows.length + pageRows.length > page.count) {
      throw new Error("The complete course information could not be loaded. Reload to try again.");
    }
    expectedCount = page.count;
    for (const row of pageRows) rows.push(row);
  } while (rows.length < expectedCount);
  return rows;
}
