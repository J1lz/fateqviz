// Minimal typings for the part of better-sqlite3 we use (no @types package: keeps the dependency list short).
declare module 'better-sqlite3' {
  interface RunResult {
    changes: number
    lastInsertRowid: number | bigint
  }
  interface Statement {
    run(...params: unknown[]): RunResult
    get(...params: unknown[]): unknown
    all(...params: unknown[]): unknown[]
  }
  class Database {
    constructor(path: string)
    readonly name: string
    readonly open: boolean
    prepare(sql: string): Statement
    exec(sql: string): this
    pragma(sql: string, opts?: { simple?: boolean }): unknown
    transaction<A extends unknown[], R>(fn: (...a: A) => R): (...a: A) => R
    close(): this
  }
  export = Database
}
