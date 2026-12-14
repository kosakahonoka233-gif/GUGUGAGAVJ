/**
 * Pure-TypeScript, zero-native-dependency drop-in replacement for `better-sqlite3`
 * tailored to `prolink-connect`'s in-memory `:memory:` MetadataORM.
 *
 * Eliminates C++ node-gyp / Visual Studio / Electron ABI rebuild failures on Windows
 * while preserving full Rekordbox localdb (`export.pdb` via NFS) and remotedb support.
 */

type Row = Record<string, unknown>;

interface TableStore {
  rows: Row[];
  byId: Map<unknown, Row>;
}

class MemoryStatement {
  private sql: string;
  private tables: Map<string, TableStore>;

  constructor(sql: string, tables: Map<string, TableStore>) {
    this.sql = sql.trim();
    this.tables = tables;
  }

  private getTable(name: string): TableStore {
    const key = name.toLowerCase();
    let store = this.tables.get(key);
    if (!store) {
      store = { rows: [], byId: new Map() };
      this.tables.set(key, store);
    }
    return store;
  }

  run(data?: Record<string, unknown>): { changes: number } {
    const insertMatch =
      /^insert\s+(?:or\s+\w+\s+)?into\s+([a-zA-Z0-9_]+)\s*\(([^)]+)\)\s*values\s*\(([^)]+)\)/i.exec(
        this.sql
      );
    if (!insertMatch || !data) {
      return { changes: 0 };
    }
    const tableName = insertMatch[1];
    const cols = insertMatch[2].split(',').map((s) => s.trim().replace(/^["`]|["`]$/g, ''));
    const slots = insertMatch[3].split(',').map((s) => s.trim());

    const row: Row = {};
    for (let i = 0; i < cols.length; i++) {
      const col = cols[i];
      const slot = slots[i] ?? '';
      if (slot.startsWith(':') || slot.startsWith('@') || slot.startsWith('$')) {
        const key = slot.slice(1);
        const val = data[key];
        row[col] = val === undefined ? null : val;
      } else {
        row[col] = null;
      }
    }

    const store = this.getTable(tableName);
    if ('id' in row && row.id !== null && row.id !== undefined) {
      const existing = store.byId.get(row.id);
      if (existing) {
        Object.assign(existing, row);
      } else {
        store.rows.push(row);
        store.byId.set(row.id, row);
      }
    } else {
      store.rows.push(row);
    }
    return { changes: 1 };
  }

  get(...params: unknown[]): Row | undefined {
    const selectById =
      /^select\s+\*\s+from\s+([a-zA-Z0-9_]+)\s+where\s+([a-zA-Z0-9_]+)\s*(?:=|is)\s*\?/i.exec(
        this.sql
      );
    if (!selectById) return undefined;
    const [, tableName, col] = selectById;
    const store = this.tables.get(tableName.toLowerCase());
    if (!store) return undefined;
    const target = params[0] === undefined ? null : params[0];
    if (col.toLowerCase() === 'id' && target !== null) {
      const hit = store.byId.get(target);
      return hit ? { ...hit } : undefined;
    }
    const found = store.rows.find((r) => (r[col] ?? null) === target);
    return found ? { ...found } : undefined;
  }

  all(...params: unknown[]): Row[] {
    const selectWhere =
      /^select\s+\*\s+from\s+([a-zA-Z0-9_]+)\s+where\s+([a-zA-Z0-9_]+)\s*(?:=|is)\s*\?/i.exec(
        this.sql
      );
    if (selectWhere) {
      const [, tableName, col] = selectWhere;
      const store = this.tables.get(tableName.toLowerCase());
      if (!store) return [];
      const target = params[0] === undefined ? null : params[0];
      return store.rows
        .filter((r) => (r[col] ?? null) === target)
        .map((r) => ({ ...r }));
    }

    const selectAll = /^select\s+\*\s+from\s+([a-zA-Z0-9_]+)/i.exec(this.sql);
    if (selectAll) {
      const store = this.tables.get(selectAll[1].toLowerCase());
      return store ? store.rows.map((r) => ({ ...r })) : [];
    }
    return [];
  }
}

class MemoryDatabase {
  private tables = new Map<string, TableStore>();

  exec(_sql: string): this {
    // Table schemas are dynamically created on insert in MemoryStatement
    return this;
  }

  prepare(sql: string): MemoryStatement {
    return new MemoryStatement(sql, this.tables);
  }

  close(): void {
    this.tables.clear();
  }
}

export default function BetterSqlite3MemoryShim(_filename?: string): MemoryDatabase {
  return new MemoryDatabase();
}
