import type { Account } from "$lib/types/accounts.js";

export async function load({ fetch }) {
	const allAccounts: Account[] = await fetch("/api/accounts").then((r) => r.json());

	return { allAccounts };
}
