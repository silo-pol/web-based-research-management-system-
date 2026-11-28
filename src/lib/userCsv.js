const HEADER_ALIASES = Object.freeze({
  name: ['name', 'fullname'],
  email: ['email', 'emailaddress'],
  idNumber: ['id', 'idnumber', 'institutionalid', 'studentstaffid'],
  department: ['department'],
  phone: ['phone', 'phonenumber'],
  password: ['password', 'temppassword'],
  expertise: ['expertise'],
  capacity: ['capacity'],
});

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
      continue;
    }

    if (character === '"' && field.length === 0) {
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

export function parseUserCsv(text) {
  const parsed = parseRecords(text);
  if (parsed.error) return { rows: [], error: parsed.error };

  const [headerRecord, ...records] = parsed.rows;
  const normalizedHeaders = headerRecord.cells.map(normalizeHeader);
  const columns = normalizedHeaders.map((header) => Object.entries(HEADER_ALIASES)
    .find(([, aliases]) => aliases.includes(header))?.[0] ?? null);
  const required = ['name', 'email'];
  const missing = required.filter((field) => !columns.includes(field));
  if (missing.length) {
    return { rows: [], error: `Missing required column${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}.` };
  }

  const duplicateHeaders = columns.filter((column, index) => column && columns.indexOf(column) !== index);
  if (duplicateHeaders.length) return { rows: [], error: `Duplicate column: ${duplicateHeaders[0]}.` };

  const rows = records.map(({ cells, line }) => {
    const user = {};
    columns.forEach((column, index) => {
      if (column) user[column] = cells[index] ?? '';
    });
    return { rowNumber: line, user };
  });
  return rows.length
    ? { rows, error: null }
    : { rows: [], error: 'The CSV contains headers but no user rows.' };
}

export function userCsvTemplateHeaders(role) {
  const headers = ['name', 'email', 'idNumber', 'department', 'phone', 'password'];
  if (role === 'supervisor') headers.push('expertise', 'capacity');
  return headers;
}

