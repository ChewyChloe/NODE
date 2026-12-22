// The part of the D1 binding NODE uses, on an in-memory SQLite database.
import {DatabaseSync} from 'node:sqlite';

export function memoryD1() {
    const db = new DatabaseSync(':memory:');
    const statement = (sql, args = []) => ({
        bind: (...values) => statement(sql, values),
        run: async () => ({meta: {changes: Number(db.prepare(sql).run(...args).changes)}}),
        first: async () => db.prepare(sql).get(...args) ?? null,
        all: async () => ({results: db.prepare(sql).all(...args)})
    });
    return {prepare: sql => statement(sql), batch: async list => { const out = []; for (const item of list) out.push(await item.run()); return out; }};
}
