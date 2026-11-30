/**
 * Answers the database requests this app makes from rows kept on the device.
 * Only what the app uses is covered; anything else is refused.
 */
export type Row = Record<string, unknown>;

export interface Filter {
  column: string;
  op: "eq" | "gte" | "gt" | "lte" | "lt" | "in";
  value: string | string[];
}

export interface Query {
  table: string;
  columns: string[] | null;
  filters: Filter[];
  order: { column: string; ascending: boolean }[];
  limit: number | null;
  offset: number;
  conflict: string[] | null;
}

const CONTROL = new Set(["select", "order", "limit", "offset", "columns", "on_conflict"]);

/** Splits a list such as a,"b, c",d. */
function splitList(text: string) {
  const items: string[] = [];
  let item = "";
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === "\\" && quoted) item += text[++i] ?? "";
    else if (char === '"') quoted = !quoted;
    else if (char === "," && !quoted) {
      items.push(item);
      item = "";
    } else item += char;
  }

  return text === "" ? [] : [...items, item];
}

export function parseQuery(url: string): Query {
  const { pathname, searchParams } = new URL(url);
  const table = pathname.slice(pathname.lastIndexOf("/") + 1);
  const select = searchParams.get("select");
  const columns = select && select !== "*" ? select.split(",") : null;

  if (columns?.some((column) => !/^\w+$/.test(column))) {
    throw new Error(`Not available offline: ${select}`);
  }

  const filters: Filter[] = [];

  for (const [column, text] of searchParams) {
    if (CONTROL.has(column)) continue;
    const match = /^(eq|gte|gt|lte|lt|in)\.([\s\S]*)$/.exec(text);
    if (!match) throw new Error(`Not available offline: ${column}=${text}`);

    const op = match[1] as Filter["op"];
    filters.push({
      column,
      op,
      value: op === "in" ? splitList(match[2].replace(/^\(|\)$/g, "")) : match[2],
    });
  }

  const number = (name: string) =>
    searchParams.has(name) ? Number(searchParams.get(name)) : null;

  return {
    table,
    columns,
    filters,
    order: (searchParams.get("order") ?? "")
      .split(",")
      .filter(Boolean)
      .map((part) => {
        const [column, direction] = part.split(".");
        return { column, ascending: direction !== "desc" };
      }),
    limit: number("limit"),
    offset: number("offset") ?? 0,
    conflict: searchParams.get("on_conflict")?.split(",") ?? null,
  };
}

const DATE = /^\d{4}-\d\d-\d\d[T ]\d\d:/;

function compare(a: unknown, b: unknown) {
  if (typeof a === "string" && typeof b === "string" && DATE.test(a) && DATE.test(b)) {
    return Date.parse(a) - Date.parse(b);
  }
  const x = Number(a);
  const y = Number(b);
  if (a !== "" && b !== "" && Number.isFinite(x) && Number.isFinite(y)) return x - y;
  return String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
}

export function matches(row: Row, filters: Filter[]) {
  return filters.every(({ column, op, value }) => {
    const actual = row[column];
    if (actual === null || actual === undefined) return false;
    if (op === "in") return (value as string[]).includes(String(actual));
    if (op === "eq") {
      return String(actual) === value || (DATE.test(String(actual)) && compare(actual, value) === 0);
    }

    const result = compare(actual, value);
    return op === "gte"
      ? result >= 0
      : op === "gt"
        ? result > 0
        : op === "lte"
          ? result <= 0
          : result < 0;
  });
}

const project = (rows: Row[], columns: string[] | null) =>
  columns
    ? rows.map((row) =>
        Object.fromEntries(columns.map((column) => [column, row[column] ?? null])),
      )
    : rows;

export function runQuery(rows: Row[], query: Query): Row[] {
  const found = rows.filter((row) => matches(row, query.filters));

  found.sort((a, b) => {
    for (const { column, ascending } of query.order) {
      const result = compare(a[column] ?? "", b[column] ?? "");
      if (result !== 0) return ascending ? result : -result;
    }
    return 0;
  });

  const end = query.limit === null ? undefined : query.offset + query.limit;
  return project(found.slice(query.offset, end), query.columns);
}

export interface Write {
  method: string;
  url: string;
  headers: Record<string, string>;
  body: string | null;
}

/** The column that identifies a row of this table. */
export const keyOf = (table: string) =>
  table === "fitness_onboarding" ? "user_id" : "id";

/**
 * Gives new rows their id here, so that sending them twice cannot add them
 * twice.
 */
export function withIds(write: Write, newId: () => string): Write {
  if (write.method !== "POST" || !write.body) return write;
  const { table } = parseQuery(write.url);
  if (keyOf(table) !== "id") return write;

  const body = JSON.parse(write.body) as Row | Row[];
  const add = (row: Row) => (row.id ? row : { ...row, id: newId() });
  const next = Array.isArray(body) ? body.map(add) : add(body);
  const url = new URL(write.url);

  // Names the columns of a list of rows; it must name the new one too.
  const columns = url.searchParams.get("columns");
  if (columns && !columns.includes('"id"')) {
    url.searchParams.set("columns", `${columns},"id"`);
  }

  return { ...write, url: url.toString(), body: JSON.stringify(next) };
}

/** Applies a change to the kept rows. Returns the rows it touched, too. */
export function applyWrite(rows: Row[], write: Write, now: string) {
  const query = parseQuery(write.url);
  const key = keyOf(query.table);

  if (write.method === "DELETE") {
    return {
      rows: rows.filter((row) => !matches(row, query.filters)),
      touched: rows.filter((row) => matches(row, query.filters)),
    };
  }

  const body = JSON.parse(write.body ?? "{}") as Row | Row[];
  const touched: Row[] = [];

  if (write.method === "PATCH") {
    const next = rows.map((row) => {
      if (!matches(row, query.filters)) return row;
      const changed = { ...row, ...(body as Row) };
      touched.push(changed);
      return changed;
    });
    return { rows: next, touched };
  }

  const next = [...rows];

  for (const [index, row] of [body].flat().entries()) {
    const at = next.findIndex((old) => old[key] === row[key]);
    // Later rows of one request stay after earlier ones.
    const created_at = new Date(Date.parse(now) + index).toISOString();
    const saved =
      at >= 0 ? { ...next[at], ...row } : { created_at, logged_at: now, ...row };
    if (at >= 0) next[at] = saved;
    else next.push(saved);
    touched.push(saved);
  }

  return { rows: next, touched };
}

/** The answer the database would have sent. */
export function answer(
  rows: Row[],
  headers: Record<string, string>,
  columns: string[] | null,
  status: number,
) {
  const accept = headers.accept ?? "";
  const json = { "content-type": "application/json" };

  if (accept.includes("vnd.pgrst.object")) {
    if (rows.length !== 1) {
      return new Response(
        JSON.stringify({
          code: "PGRST116",
          details: `The result contains ${rows.length} rows`,
          hint: null,
          message: "Cannot coerce the result to a single JSON object",
        }),
        { status: 406, headers: json },
      );
    }
    return new Response(JSON.stringify(project(rows, columns)[0]), { status, headers: json });
  }

  return new Response(JSON.stringify(project(rows, columns)), { status, headers: json });
}
