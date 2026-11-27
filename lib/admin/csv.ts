/**
 * CSV with spreadsheet formula injection neutralised: waitlist addresses are typed by
 * anonymous visitors, and "=..." would otherwise run when opened in Excel or Sheets.
 */
export function toCsv(rows: string[][]) {
  const cell = (value: string) => {
    const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
    return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
  };
  return rows.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
}
