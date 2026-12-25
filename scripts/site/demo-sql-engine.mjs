// Self-contained browser-executable SQLite query & mutation engine serialized into /demo/index.html.

export function createDemoSqlEngine() {
  function parseLiteral(raw, bindArgs, ref) {
    const token = raw.trim();
    if (token === "?") {
      const val = bindArgs[ref.i];
      ref.i += 1;
      return val === undefined ? null : val;
    }
    if (/^null$/i.test(token)) return null;
    if (/^true$/i.test(token)) return 1;
    if (/^false$/i.test(token)) return 0;
    if (
      (token.startsWith("'") && token.endsWith("'")) ||
      (token.startsWith('"') && token.endsWith('"'))
    ) {
      return token.slice(1, -1).replace(/''/g, "'");
    }
    if (/^[+-]?\d+(\.\d+)?$/.test(token)) return Number(token);
    return token;
  }

  function splitCsv(input) {
    const parts = [];
    let cur = "";
    let quote = null;
    for (let i = 0; i < input.length; i += 1) {
      const ch = input[i];
      if (quote) {
        cur += ch;
        if (ch === quote && input[i + 1] !== quote) {
          quote = null;
        } else if (ch === quote) {
          cur += input[i + 1];
          i += 1;
        }
      } else if (ch === "'" || ch === '"') {
        quote = ch;
        cur += ch;
      } else if (ch === ",") {
        parts.push(cur.trim());
        cur = "";
      } else {
        cur += ch;
      }
    }
    if (cur.trim()) parts.push(cur.trim());
    return parts;
  }

  function unquote(raw) {
    return raw.trim().replace(/^["`[]|["`\]]$/g, "");
  }

  function matchWhere(whereSql, colNames, row, rowIdx, bindArgs, ref) {
    if (!whereSql?.trim()) return true;
    const evalAtom = (atom) => {
      const trimmed = atom.trim();
      const castLike = /^CAST\(\s*["`]?(\w+)["`]?\s+AS\s+TEXT\s*\)\s+LIKE\s+(.+)$/i.exec(trimmed);
      if (castLike) {
        const idx = colNames.indexOf(castLike[1]);
        const pat = String(parseLiteral(castLike[2], bindArgs, ref) ?? "");
        const needle = pat.replace(/^%|%$/g, "").toLowerCase();
        return String(idx >= 0 ? (row[idx] ?? "") : "")
          .toLowerCase()
          .includes(needle);
      }
      const nullCheck = /^["`]?(\w+)["`]?\s+IS\s+(NOT\s+)?NULL$/i.exec(trimmed);
      if (nullCheck) {
        const idx = colNames.indexOf(nullCheck[1]);
        const val = idx >= 0 ? row[idx] : null;
        return nullCheck[2] ? val !== null && val !== undefined : val === null || val === undefined;
      }
      const cmp = /^["`]?(\w+)["`]?\s*(=|!=|<>|<=|>=|<|>|LIKE)\s*(.+)$/i.exec(trimmed);
      if (!cmp) return true;
      const colName = cmp[1];
      const op = cmp[2].toUpperCase();
      const rhs = parseLiteral(cmp[3], bindArgs, ref);
      const colIdx = colNames.indexOf(colName);
      const lhs = colName.toLowerCase() === "rowid" ? rowIdx + 1 : colIdx >= 0 ? row[colIdx] : null;
      if (op === "LIKE") {
        const needle = String(rhs ?? "")
          .replace(/^%|%$/g, "")
          .toLowerCase();
        return String(lhs ?? "")
          .toLowerCase()
          .includes(needle);
      }
      if (op === "=") return String(lhs) === String(rhs);
      if (op === "!=" || op === "<>") return String(lhs) !== String(rhs);
      const nl = Number(lhs);
      const nr = Number(rhs);
      if (op === "<") return nl < nr;
      if (op === "<=") return nl <= nr;
      if (op === ">") return nl > nr;
      if (op === ">=") return nl >= nr;
      return true;
    };
    return whereSql.split(/\s+OR\s+/i).some((grp) => grp.split(/\s+AND\s+/i).every(evalAtom));
  }

  function executeQuery(state, args) {
    const dbName = String(args.dbName || "");
    const db = state.databases[dbName];
    if (!db) throw new Error(`Unknown SQLite database: ${dbName}`);
    const sql = String(args.sql || "")
      .trim()
      .replace(/;+\s*$/, "");
    if (!sql) throw new Error("SQL query is required.");
    if (sql.includes(";")) throw new Error("ERR_MULTI_STATEMENT_FORBIDDEN: single statement only.");
    if (!/^(SELECT|PRAGMA|EXPLAIN)\b/i.test(sql)) {
      throw new Error("Read-only query tool accepts SELECT, PRAGMA, or EXPLAIN only.");
    }
    const bindArgs = Array.isArray(args.bindArgs) ? args.bindArgs : [];
    const limit = Math.max(1, Math.min(200, Number(args.limit) || 50));
    const offset = Math.max(0, Number(args.offset) || 0);

    if (/^PRAGMA\s+user_version/i.test(sql)) {
      return {
        dbName,
        sql,
        columns: ["user_version"],
        rows: [[db.version]],
        rowCount: 1,
        limit,
        offset,
        hasMore: false,
        durationMs: 1,
      };
    }
    const pragmaTbl = /^PRAGMA\s+table_info\(\s*["'`]?(\w+)["'`]?\s*\)/i.exec(sql);
    if (pragmaTbl) {
      const tbl = db.tables[pragmaTbl[1]];
      if (!tbl) throw new Error(`Table not found: ${pragmaTbl[1]}`);
      const rows = tbl.columns.map((c) => [
        c.cid,
        c.name,
        c.type,
        c.notNull ? 1 : 0,
        c.defaultValue,
        c.primaryKeyOrder,
      ]);
      return {
        dbName,
        sql,
        columns: ["cid", "name", "type", "notnull", "dflt_value", "pk"],
        rows,
        rowCount: rows.length,
        limit,
        offset,
        hasMore: false,
        durationMs: 1,
      };
    }

    const fromMatch = /^SELECT\s+([\s\S]+?)\s+FROM\s+["`]?(\w+)["`]?([\s\S]*)$/i.exec(sql);
    if (!fromMatch) throw new Error(`Unsupported SELECT syntax in sandbox: ${sql}`);
    const selectPart = fromMatch[1].trim();
    const tableName = fromMatch[2];
    let tail = (fromMatch[3] || "").trim();

    let sqlLimit = limit;
    let sqlOffset = offset;
    const limMatch = /\s+LIMIT\s+(\d+)(?:\s+OFFSET\s+(\d+))?$/i.exec(tail);
    if (limMatch) {
      sqlLimit = Math.min(200, Number(limMatch[1]));
      if (limMatch[2] !== undefined && offset === 0) sqlOffset = Number(limMatch[2]);
      tail = tail.slice(0, limMatch.index).trim();
    }
    let orderCol = null;
    let orderDir = "ASC";
    const ordMatch = /\s+ORDER\s+BY\s+["`]?(\w+)["`]?(?:\s+(ASC|DESC))?$/i.exec(tail);
    if (ordMatch) {
      orderCol = ordMatch[1];
      orderDir = (ordMatch[2] || "ASC").toUpperCase();
      tail = tail.slice(0, ordMatch.index).trim();
    }
    const whereMatch = /^WHERE\s+([\s\S]+)$/i.exec(tail);
    const whereSql = whereMatch ? whereMatch[1].trim() : "";

    let colNames;
    let sourceRows;
    if (tableName.toLowerCase() === "sqlite_master") {
      colNames = ["type", "name", "tbl_name", "rootpage", "sql"];
      sourceRows = Object.values(db.tables).map((t, i) => [t.type, t.name, t.name, i + 2, t.sql]);
    } else {
      const tbl = db.tables[tableName];
      if (!tbl) throw new Error(`No such table or view: ${tableName}`);
      colNames = tbl.columns.map((c) => c.name);
      sourceRows = tbl.rows;
    }

    const filtered = [];
    for (let i = 0; i < sourceRows.length; i += 1) {
      if (matchWhere(whereSql, colNames, sourceRows[i], i, bindArgs, { i: 0 })) {
        filtered.push({ row: sourceRows[i], rowid: i + 1 });
      }
    }
    if (orderCol) {
      const idx = colNames.indexOf(orderCol);
      if (idx >= 0) {
        filtered.sort((a, b) => {
          const av = a.row[idx];
          const bv = b.row[idx];
          if (av === bv) return 0;
          if (av === null || av === undefined) return -1;
          if (bv === null || bv === undefined) return 1;
          const cmp =
            typeof av === "number" && typeof bv === "number"
              ? av - bv
              : String(av).localeCompare(String(bv));
          return orderDir === "DESC" ? -cmp : cmp;
        });
      }
    }

    let outCols = colNames;
    let project = (entry) => entry.row.slice();
    if (/^rowid\s+AS\s+["`]?__dx_rowid__["`]?\s*,\s*\*$/i.test(selectPart)) {
      outCols = ["__dx_rowid__", ...colNames];
      project = (entry) => [entry.rowid, ...entry.row];
    } else if (selectPart !== "*") {
      const requested = splitCsv(selectPart).map(unquote);
      outCols = requested;
      project = (entry) =>
        requested.map((c) => {
          const idx = colNames.indexOf(c);
          return idx >= 0 ? entry.row[idx] : null;
        });
    }

    const page = filtered.slice(sqlOffset, sqlOffset + sqlLimit).map(project);
    return {
      dbName,
      sql,
      columns: outCols,
      rows: page,
      rowCount: page.length,
      limit: sqlLimit,
      offset: sqlOffset,
      hasMore: sqlOffset + page.length < filtered.length,
      durationMs: 2,
    };
  }

  function executeMutation(state, args) {
    const dbName = String(args.dbName || "");
    const db = state.databases[dbName];
    if (!db) throw new Error(`Unknown SQLite database: ${dbName}`);
    const sql = String(args.sql || "")
      .trim()
      .replace(/;+\s*$/, "");
    const bindArgs = Array.isArray(args.bindArgs) ? args.bindArgs : [];
    const allowFull = Boolean(args.allowFullTableMutation);

    const syncPendingView = () => {
      const orders = db.tables.checkout_orders;
      const view = db.tables.v_pending_orders;
      if (orders && view) {
        view.rows = orders.rows
          .filter((r) => String(r[4]) !== "SYNCED")
          .map((r) => [r[0], r[3], r[4]]);
      }
    };

    const upd = /^UPDATE\s+["`]?(\w+)["`]?\s+SET\s+([\s\S]+?)(?:\s+WHERE\s+([\s\S]+))?$/i.exec(sql);
    if (upd) {
      const tbl = db.tables[upd[1]];
      if (tbl?.type !== "table") throw new Error(`Writable table not found: ${upd[1]}`);
      if (!upd[3] && !allowFull) {
        throw new Error("Blocked full-table UPDATE without WHERE (set allowFullTableMutation).");
      }
      const colNames = tbl.columns.map((c) => c.name);
      const assignTokens = splitCsv(upd[2]);
      let affected = 0;
      for (let i = 0; i < tbl.rows.length; i += 1) {
        const ref = { i: 0 };
        const assigns = assignTokens.map((part) => {
          const eq = part.indexOf("=");
          return [unquote(part.slice(0, eq)), parseLiteral(part.slice(eq + 1), bindArgs, ref)];
        });
        if (matchWhere(upd[3] || "", colNames, tbl.rows[i], i, bindArgs, ref)) {
          for (const [col, val] of assigns) {
            const ci = colNames.indexOf(col);
            if (ci >= 0) tbl.rows[i][ci] = val;
          }
          affected += 1;
        }
      }
      syncPendingView();
      return { dbName, sql, affectedRows: affected, durationMs: 3 };
    }

    const ins = /^INSERT\s+INTO\s+["`]?(\w+)["`]?\s*\(([^)]+)\)\s*VALUES\s*\(([^)]+)\)$/i.exec(sql);
    if (ins) {
      const tbl = db.tables[ins[1]];
      if (tbl?.type !== "table") throw new Error(`Writable table not found: ${ins[1]}`);
      const colNames = tbl.columns.map((c) => c.name);
      const cols = splitCsv(ins[2]).map(unquote);
      const rawVals = splitCsv(ins[3]);
      const ref = { i: 0 };
      const newRow = tbl.columns.map((c) =>
        c.defaultValue !== null ? c.defaultValue.replace(/^'|'$/g, "") : null,
      );
      for (let i = 0; i < cols.length; i += 1) {
        const ci = colNames.indexOf(cols[i]);
        if (ci >= 0) newRow[ci] = parseLiteral(rawVals[i] || "NULL", bindArgs, ref);
      }
      tbl.rows.push(newRow);
      syncPendingView();
      return { dbName, sql, affectedRows: 1, lastInsertRowId: tbl.rows.length, durationMs: 3 };
    }

    const del = /^DELETE\s+FROM\s+["`]?(\w+)["`]?(?:\s+WHERE\s+([\s\S]+))?$/i.exec(sql);
    if (del) {
      const tbl = db.tables[del[1]];
      if (tbl?.type !== "table") throw new Error(`Writable table not found: ${del[1]}`);
      if (!del[2] && !allowFull) {
        throw new Error("Blocked full-table DELETE without WHERE (set allowFullTableMutation).");
      }
      const colNames = tbl.columns.map((c) => c.name);
      const before = tbl.rows.length;
      tbl.rows = tbl.rows.filter(
        (row, idx) => !matchWhere(del[2] || "", colNames, row, idx, bindArgs, { i: 0 }),
      );
      syncPendingView();
      return { dbName, sql, affectedRows: before - tbl.rows.length, durationMs: 2 };
    }
    throw new Error(`Unsupported mutation SQL in sandbox: ${sql}`);
  }

  return { executeQuery, executeMutation };
}
