export function addedMatrix(rows) {
  if (rows.length > 256) throw Error("Added matrix exceeds 256 jobs");
  const matrix = { include: rows };
  if (new TextEncoder().encode(JSON.stringify(matrix)).length > 65536)
    throw Error("Added matrix exceeds 64 KiB");
  return matrix;
}
