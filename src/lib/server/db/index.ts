import { drizzle, type SQLiteBunDatabase } from "drizzle-orm/bun-sqlite";
import { migrate } from "drizzle-orm/bun-sqlite/migrator";

type AppDatabase = SQLiteBunDatabase;

let _db: AppDatabase | null = null;

function getDb(): AppDatabase {
	if (_db) {
		return _db;
	}

	const dbPath = process.env.DATABASE_URL ?? "finances.db";
	console.log("Connecting to database at:", dbPath);

	_db = drizzle(dbPath);
	console.log("Database connected");

	console.log("Running migrations...");
	migrate(_db, { migrationsFolder: "drizzle" });
	console.log("Migrations complete");

	return _db;
}

export const db = new Proxy({} as AppDatabase, {
	get(_target, prop) {
		return getDb()[prop as keyof AppDatabase];
	},
});
