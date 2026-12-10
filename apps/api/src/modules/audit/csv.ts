/** Quote CSV cells and keep spreadsheet programs from running user-supplied formulas. */
export function csvRow(values: readonly string[]): string {
  return values.map((value) => {
    const safeValue = /^[\t\r\n]|^\s*[=+\-@＝＋－＠]/u.test(value) ? `'${value}` : value;
    return `"${safeValue.replaceAll('"', '""')}"`;
  }).join(",") + "\r\n";
}
