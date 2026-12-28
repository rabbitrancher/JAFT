/**
 * Converts a string to Title Case, e.g. "hello world" -> "Hello World"
 */
export function toTitleCase(str: string): string {
	return str
		.split(" ")
		.map((word) => word.charAt(0).toUpperCase() + word.substring(1).toLowerCase())
		.join(" ");
}

/**
 * Converts a string to Sentence case, e.g. "hello world" -> "Hello world"
 */
export function toSentenceCase(str: string): string {
	const lower = str.toLowerCase();
	return lower.charAt(0).toUpperCase() + lower.slice(1);
}

/**
 * Formats a number in cents (120) as USD currency ($1.20)
 */
export function formatCurrency(cents: number): string {
	const value = cents / 100;
	return new Intl.NumberFormat("en-US", {
		style: "currency",
		currency: "USD",
	}).format(value);
}

/**
 * Formats a date as "YYYY-MM-DD" in local time.
 */
export function formatLocalDate(date: Date): string {
	const month = String(date.getMonth() + 1).padStart(2, "0");
	const day = String(date.getDate()).padStart(2, "0");
	return `${date.getFullYear()}-${month}-${day}`;
}

/**
 * Formats a "YYYY-MM" key as a short human-readable month, e.g. "2026-06" -> "Jun 2026"
 */
export function formatMonthLabel(monthKey: string): string {
	const [year, month] = monthKey.split("-");
	return new Date(Number(year), Number(month) - 1, 1).toLocaleDateString("en-US", {
		month: "short",
		year: "numeric",
	});
}

/**
 * Converts a dollar value to total cents.
 */
export function toCents(input: string | number): number {
	return Math.round(Number(input) * 100);
}

/**
 * Coverts cents into a dollar string.
 */
export function fromCents(cents: number): string {
	return (cents / 100).toFixed(2);
}
