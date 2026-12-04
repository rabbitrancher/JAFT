import type { Balance } from "./graphs/types";

export const accountTypes = ["checking", "savings", "cash", "investment", "other"] as const;

export type AccountType = (typeof accountTypes)[number];

export type AccountName = string;

export type AccountId = number;

/**
 * Checks if a passed string is one of the possible accountTypes
 * @param value A string that is being checked to see if it an AccountType
 * @returns Whether or not the string is a valid AccountType
 */
export function isAccountType(value: unknown): value is AccountType {
	return (accountTypes as readonly unknown[]).includes(value);
}

/**
 * Represents an Account as stored in the app.
 */
export type Account = {
	id: number;
	name: string;
	type: AccountType;
	startingBalance: Balance;
	archived: boolean;
};
