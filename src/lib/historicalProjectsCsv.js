function parseRecords(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  let line = 1;
  let rowLine = 1;
  const source = text.replace(/^\uFEFF/, '');

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    if (quoted) {
      if (character === '"' && source[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
        if (character === '\n') line += 1;
      }
    } else if (character === '"' && field.length === 0) {
      quoted = true;
    } else if (character === ',') {
      row.push(field.trim());
      field = '';
    } else if (character === '\n' || character === '\r') {
      row.push(field.trim());
      field = '';
      if (row.some((cell) => cell !== '')) rows.push({ cells: row, line: rowLine });
      row = [];
      if (character === '\r' && source[index + 1] === '\n') index += 1;
      line += 1;
      rowLine = line;
    } else {
      field += character;
    }
  }

  if (quoted) return { error: 'The CSV contains an unclosed quoted field.' };
  row.push(field.trim());
  if (row.some((cell) => cell !== '')) rows.push({ cells: row, line: rowLine });
  if (!rows.length) return { error: 'The CSV file is empty.' };
  return { rows };
}

function normalizeHeader(value) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

const HEADER_ALIASES = {
  title: ['title', 'projecttitle', 'name'],
  department: ['department', 'faculty'],
  year: ['year', 'completionyear', 'academicyear'],
  description: ['description', 'abstract', 'summary'],
};

export function parseHistoricalProjectsCsv(text) {
  const parsed = parseRecords(text);
  if (parsed.error) return { rows: [], error: parsed.error };

  const [headerRecord, ...records] = parsed.rows;
  const columns = headerRecord.cells.map((header) => Object.entries(HEADER_ALIASES)
    .find(([, aliases]) => aliases.includes(normalizeHeader(header)))?.[0] ?? null);
  const missing = ['title', 'department', 'year'].filter((field) => !columns.includes(field));
  if (missing.length) return { rows: [], error: `Missing required column${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}.` };
  const duplicates = columns.filter((column, index) => column && columns.indexOf(column) !== index);
  if (duplicates.length) return { rows: [], error: `Duplicate column: ${duplicates[0]}.` };

  const rows = records.map(({ cells, line }) => {
    const project = {};
    columns.forEach((column, index) => {
      if (column) project[column] = cells[index] ?? '';
    });
    return { rowNumber: line, project };
  });
  return rows.length
    ? { rows, error: null }
    : { rows: [], error: 'The CSV contains headers but no project rows.' };
}

export const historicalProjectsCsvHeaders = Object.freeze(['title', 'department', 'year', 'description']);
