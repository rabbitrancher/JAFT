<script lang="ts">
	import { DEFAULT_SELECTED_HEADERS, type ValidColumnKey } from "$lib/types/tableHeaders.js";
	import { fromCents, toTitleCase } from "$lib/utils/format.js";
	import { onMount, tick } from "svelte";
	import {
		ChevronDown,
		ChevronUp,
		CircleCheckBig,
		Pencil,
		Search,
		SquareCheckBig,
		Trash2,
	} from "@lucide/svelte/icons";
	import { page } from "$app/state";
	import Fuse from "fuse.js";
	import type { Entry, TransactionType } from "$lib/types/entries.js";

	/**
	 * Represents the type of a field in the EditValues object, based on the column key.
	 *
	 * @template K The column key.
	 */
	type FieldType<K> = K extends "amount" ? number : K extends "type" ? TransactionType : string;

	/**
	 * Represents the object containing the values of the row currently being edited.
	 * The properties of this object are determined by the ValidColumnKey type, and their types are determined by the FieldType type.
	 */
	type EditValues = {
		[K in ValidColumnKey]: FieldType<K>;
	};

	type SortDirection = "ASC" | "DESC";

	let { data } = $props();
	let entries = $derived(data.entries);

	$effect(() => {
		entries = data.entries;
	});

	let categories = $derived(data.categories);

	$effect(() => {
		categories = data.categories;
	});

	/**
	 * Stores the configuration of the table headers, including which headers are currently selected for display.
	 * This is initialized with the default selected headers.
	 */
	let possibleHeaders = $state(DEFAULT_SELECTED_HEADERS);

	/**
	 * Stores whether the enforcement of categories is currently enabled or disabled.
	 * When enabled, users can only select from existing categories when editing a row.
	 * When disabled, users can enter a new category when editing a row.
	 */
	let categoriesEnforced = $state<boolean>(true);

	// svelte-ignore non_reactive_update
	/**
	 * Stores a reference to the HTML input element used for searching.
	 */
	let searchInput: HTMLInputElement;

	let searchQuery = $state("");

	let accountFilter = $state<string>("");

	let accountOptions = $derived([...data.accounts].sort((a, b) => a.name.localeCompare(b.name)));

	let curDir = $state<SortDirection>("DESC");
	let curSortKey = $state<keyof EditValues>("date");

	/**
	 * The ID of the current row being edited, corresponding to the SQL id
	 */
	let curEditId = $state<number | null>(null);

	/**
	 * The values of the row currently being edited on the table
	 */
	let editValues = $state<EditValues | null>(null);

	/**
	 * A state variable that tracks whether the category suggestions should be displayed.
	 * When set to true, the category suggestions will be shown, and when set to false, they will be hidden.
	 */
	let showCategorySuggestions = $state(false);

	/**
	 * A derived store that generates a list of category suggestions based on the currently edited category.
	 * If editValues is null, returns an empty array.
	 * Otherwise, filters the categories based on the input (returns all if input is empty).
	 */
	let categorySuggestions = $derived(
		editValues
			? categories
					.filter((c: string) =>
						c.toLowerCase().includes((editValues?.category || "").toLowerCase()),
					)
					.sort()
			: [],
	);

	/**
	 * Stores whether the description suggestions should currently be shown or not.
	 * Description suggestions are a list of previously entered descriptions that match the current input.
	 */
	let showDescSuggestions = $state(false);

	/**
	 * Contains the error message for if a entry was not saved upon edit.
	 */
	let saveError = $state<string | null>(null);

	/**
	 * The ID of the row that could be deleted if confirmDelete() is called, corresponding to the SQL id.
	 */
	let pendingDeleteId = $state<number | null>(null);

	/**
	 * Contains the error message for if an entry was not deleted upon delete.
	 */
	let deleteError = $state<string | null>(null);

	/**
	 * The date to highlight, set via the ?highlight= URL param from graph navigation.
	 * All rows matching this date will be highlighted and scrolled into view on load.
	 */
	let highlightDate = $state<string | null>(null);

	/**
	 * A derived store that returns the sorted entries based on the current sort key and direction.
	 * This store is updated automatically whenever the sort key or direction changes.
	 */
	let sortedEntries = $derived.by(() => {
		// Create a copy so we don't mutate the raw server props
		const entriesCopy = [...entries];

		return entriesCopy.sort((a, b) => {
			const valA = a[curSortKey as keyof typeof a];
			const valB = b[curSortKey as keyof typeof b];

			if (valA === null || valA === undefined) return 1;
			if (valB === null || valB === undefined) return -1;

			if (valA < valB) {
				return curDir === "ASC" ? -1 : 1;
			}
			if (valA > valB) {
				return curDir === "ASC" ? 1 : -1;
			}
			return 0;
		});
	});

	/**
	 * Creates a Fuse.js instance for searching through the sorted entries based on the currently selected headers.
	 * This Fuse instance is used to generate the search results that filters the table.
	 */
	const searchFuse = $derived(
		new Fuse(sortedEntries, {
			threshold: 0.4,
			keys: possibleHeaders
				.filter(
					(h) =>
						h.selected && ["notes", "category", "description", "account"].includes(h.header.key),
				)
				.map((h) => h.header.key),
		}),
	);

	/**
	 * A derived store that generates a filtered list of entries based on the current filter and search query.
	 *
	 * This store takes into account the currently selected account filter and search query.
	 *
	 * @returns {Array} A filtered list of entries.
	 */
	let filteredEntries = $derived.by(() => {
		let result = sortedEntries;

		if (accountFilter) {
			result = result.filter((e) => e.account === accountFilter || e.to_account === accountFilter);
		}

		if (searchQuery.trim()) {
			const results = searchFuse.search(searchQuery).map((r) => r.item);
			result = result.filter((e) => results.some((r) => r.id === e.id));
		}

		return result;
	});

	let descriptions = $derived([
		...new Set(
			entries
				.map((entry) => entry.description)
				.filter((description): description is string => description !== null),
		),
	]);

	/**
	 * Creates a Fuse.js instance for searching through the list of previously entered descriptions.
	 * This Fuse instance is used to generate the description suggestions.
	 */
	const descFuse = $derived(new Fuse(descriptions, { threshold: 0.4 }));

	/**
	 * A derived store that generates a list of description suggestions based on the currently edited description.
	 * If the edited description is empty, an empty array is returned.
	 * Otherwise, the description is used as a search query in the descFuse instance, and up to 5 matching descriptions are returned.
	 */
	let descSuggestions = $derived(
		editValues && editValues.description.length > 0
			? descFuse
					.search(editValues.description)
					.slice(0, 5)
					.map((r) => r.item)
			: [],
	);

	// On page load, if there is local storage, use that instead of the default values for table headers for the selected headers, as well as if categories are enforced.
	// Also check for a highlight param from graph navigation and scroll to the matching row if found.
	onMount(async () => {
		const headersSaved = localStorage.getItem("table_headers");
		if (headersSaved) {
			const parsedHeaders = JSON.parse(headersSaved);
			if (parsedHeaders.length > 0) {
				possibleHeaders = parsedHeaders;
			}
		}

		const categoriesEnforcedSaved = localStorage.getItem("categories_enforced");
		if (categoriesEnforcedSaved != null) {
			const parsedEnforcement = JSON.parse(categoriesEnforcedSaved);
			categoriesEnforced = parsedEnforcement;
		}

		const dateParam = page.url.searchParams.get("date");
		if (dateParam) {
			highlightDate = dateParam;
			await tick();
			document
				.querySelector(`tr[data-date="${dateParam}"]`)
				?.scrollIntoView({ behavior: "smooth", block: "center" });
		}
	});

	/**
	 * Sorts the entries based on the specified key.
	 * If the same key is clicked again, the sort direction is toggled.
	 * @param key The key to sort by.
	 */
	function sort_by(key: keyof EditValues) {
		// don't re-sort while a row is being edited
		if (curEditId !== null) {
			return;
		}

		if (curSortKey === key) {
			curDir = curDir === "ASC" ? "DESC" : "ASC";
		} else {
			curSortKey = key;
			curDir = "DESC";
		}
	}

	/**
	 * Switches a row into edit mode, pre-filling inputs with current values.
	 * Saves any previously edited row first.
	 */
	async function editLine(entry: Entry) {
		const success = await doneEdit();
		// if the previous edit was not a success, do not switch to a new line for editing
		if (!success) {
			return;
		}
		curEditId = entry.id;
		editValues = {
			date: entry.date,
			amount: entry.amount / 100,
			type: entry.type as TransactionType,
			account: entry.account,
			to_account: entry.to_account ?? "",
			category: entry.category ?? "",
			description: entry.description ?? "",
			notes: entry.notes ?? "",
		} as EditValues;
	}

	/**
	 * Saves the currently edited row to the server, then exits edit mode.
	 * Passes the current categories enforcement setting so the server knows whether to allow new categories or reject them.
	 * @returns true if the edit was successful, or false if there was an error
	 */
	async function doneEdit(): Promise<boolean> {
		// if this was called when nothing was selected, it's considered a pass
		if (curEditId === null || editValues === null) {
			return true;
		}
		const result = await fetch(`/api/entries/${curEditId}`, {
			method: "PATCH",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				updates: editValues,
				allowNewCategories: !categoriesEnforced,
			}),
		});
		const json = await result.json();
		if (!result.ok) {
			saveError = json.error;
			return false;
		}
		entries = entries.map((entry) => (entry.id === json.id ? json : entry));
		if (json.category && !categories.includes(json.category)) {
			categories = [...categories, json.category];
		}
		resetLines();
		return true;
	}

	/**
	 * Automatically resets the to_account field to an empty string when the type is changed to a non-transfer type.
	 */
	$effect(() => {
		if (editValues && editValues.type !== "transfer") {
			editValues.to_account = "";
		}
	});

	/**
	 * Enables deletion of the currently edited row.
	 * Sets a timeout to disable deletion after 3 seconds unless attempted again.
	 */
	function enableDelete() {
		pendingDeleteId = curEditId;
		// after 3 seconds, disable delete unless attempted again
		setTimeout(() => {
			pendingDeleteId = null;
		}, 3000);
	}

	/**
	 * Confirms deletion of the currently edited row.
	 * Sends a DELETE request to the server with the ID of the row to be deleted.
	 * If the deletion is successful, invalidates all data and resets edit/delete state.
	 * @returns true if the deletion was successful, or false if there was an error
	 */
	async function confirmDelete(): Promise<boolean> {
		if (curEditId === null || editValues === null) {
			return true;
		}
		const result = await fetch(`/api/entries/${pendingDeleteId}`, {
			method: "DELETE",
			headers: { "Content-Type": "application/json" },
		});
		const json = await result.json();
		if (!result.ok) {
			deleteError = json.error;
			return false;
		}
		entries = entries.filter((entry) => entry.id !== pendingDeleteId);
		resetLines();
		return true;
	}

	/**
	 * Resets all edit/delete-related state variables to their default null values.
	 * This function is called after a successful edit or delete operation.
	 */
	function resetLines() {
		curEditId = null;
		editValues = null;
		saveError = null;
		pendingDeleteId = null;
		deleteError = null;
	}
</script>

<!--stores all unique categories from the sql db-->
<datalist id="categories">
	{#each categories as category (category)}
		<option value={category}></option>
	{/each}
</datalist>

<div class="table-header-row">
	<h1>Your Entries</h1>
	<div class="search-row" style="align-self: flex-end;">
		{#if data.accounts.length > 0 && entries.length !== 0}
			<select bind:value={accountFilter} class="account-filter" aria-label="Filter by account">
				<option value="">All Accounts</option>
				{#each accountOptions as account (account.id)}
					<option value={account.name}>{account.name}</option>
				{/each}
			</select>
		{/if}
		{#if possibleHeaders.filter((h) => h.selected && ["notes", "category", "description"].includes(h.header.key)).length > 0 && entries.length !== 0}
			<div class="search-box">
				<Search
					size={14}
					aria-hidden="true"
					class="clickable"
					onclick={() => searchInput.focus()}
				/>
				<input
					type="text"
					class="search-input"
					placeholder="Search entries..."
					bind:value={searchQuery}
					bind:this={searchInput}
					onfocus={() => searchInput.select()}
				/>
			</div>
		{/if}
	</div>
</div>

{#if entries.length === 0}
	<p>No entries yet.</p>
{:else}
	<table>
		<thead>
			<tr>
				<th class="icon-col"></th>
				{#each possibleHeaders as header (header.header.key)}
					{#if header.selected}
						<th
							class="clickable"
							class:selected={header.header.key === curSortKey}
							onclick={() => sort_by(header.header.key)}
							title={header.header.key === curSortKey
								? curDir === "ASC"
									? "Sorted: Low to High"
									: "Sorted: High to Low"
								: "Click to sort by " + header.header.label}
						>
							{header.header.label}
							<span>
								{#if header.header.key === curSortKey}
									{#if header.header.key === curSortKey}
										{#if curDir === "ASC"}
											<ChevronUp size={14} />
										{:else}
											<ChevronDown size={14} />
										{/if}
									{:else}
										<ChevronUp size={14} class="hidden" />
									{/if}
								{/if}
							</span>
						</th>
					{/if}
				{/each}
				<th class="icon-col hidden"></th>
			</tr>
		</thead>
		<tbody>
			{#each filteredEntries as entry (entry.id)}
				<tr data-date={entry.date} class:highlighted={entry.date === highlightDate}>
					<td class="icon-col">
						{#if entry.id !== curEditId}
							<span title="Edit Entry">
								<Pencil class="clickable" size={16} onclick={() => editLine(entry)} />
							</span>
						{:else}
							<span title="Save Entry">
								<SquareCheckBig class="clickable" size={16} onclick={() => doneEdit()} />
							</span>
							{#if saveError}
								<span class="error">{saveError}</span>
							{/if}
						{/if}
					</td>
					{#each possibleHeaders as header (header.header.key)}
						{#if header.selected}
							<td class:edit={entry.id === curEditId && editValues}>
								{#if entry.id === curEditId && editValues}
									<!-- edit mode -->
									{#if header.header.key === "date"}
										<input type="date" bind:value={editValues.date} />
									{:else if header.header.key === "amount"}
										<input type="number" step="0.01" bind:value={editValues.amount} />
									{:else if header.header.key === "type"}
										<select bind:value={editValues.type}>
											<option value="expense">Expense</option>
											<option value="income">Income</option>
											<option value="transfer">Transfer</option>
										</select>
									{:else if header.header.key === "account"}
										<select bind:value={editValues.account}>
											{#each data.accounts as account (account.id)}
												<option value={account.name}>
													{account.name}
												</option>
											{/each}
										</select>
									{:else if header.header.key === "to_account"}
										{#if editValues.type === "transfer"}
											<select bind:value={editValues.to_account}>
												<!--'""' will be converted to null when edit submission is processed-->
												<option value="">None</option>

												{#each data.accounts.filter((account) => account.name !== editValues?.account) as account (account.id)}
													<option value={account.name}>
														{account.name}
													</option>
												{/each}
											</select>
										{:else}
											<!--Note that there is an $effect that sets editValues.toAccount = "" if the editValues.type !== "transfer"-->{/if}
									{:else if header.header.key === "category"}
										<div class="autocomplete">
											<input
												type="text"
												bind:value={editValues!.category}
												onfocus={() => (showCategorySuggestions = true)}
												onblur={() => (showCategorySuggestions = false)}
												autocomplete="off"
											/>

											<ChevronDown class="dropdown-arrow" size={14} strokeWidth="3.2" />

											{#if showCategorySuggestions && categorySuggestions.length > 0}
												<ul class="suggestions">
													{#each categorySuggestions as suggestion (suggestion)}
														<li>
															<button
																type="button"
																onmousedown={() => {
																	if (editValues) {
																		editValues.category = suggestion;
																	}
																	showCategorySuggestions = false;
																}}
															>
																{suggestion}
															</button>
														</li>
													{/each}
												</ul>
											{/if}
										</div>
									{:else if header.header.key === "description"}
										<div class="autocomplete">
											<input
												type="text"
												bind:value={editValues.description}
												onfocus={() => (showDescSuggestions = true)}
												onblur={() => (showDescSuggestions = false)}
												autocomplete="off"
											/>
											{#if showDescSuggestions && descSuggestions.length > 0}
												<ul class="suggestions">
													{#each descSuggestions as suggestion (suggestion)}
														<li>
															<button
																type="button"
																onmousedown={() => (editValues!.description = suggestion)}
															>
																{suggestion}
															</button>
														</li>
													{/each}
												</ul>
											{/if}
										</div>
									{:else if header.header.key === "notes"}
										<input type="text" bind:value={editValues.notes} />
									{/if}
								{:else}
									<!-- display mode -->
									{#if header.header.key === "date"}
										{new Date(entry.date + "T00:00:00").toLocaleDateString()}
									{:else if header.header.key === "amount"}
										${fromCents(entry.amount)}
									{:else if header.header.key === "type"}
										{toTitleCase(entry.type)}
									{:else}
										{entry[header.header.key as keyof typeof entry]}
									{/if}
								{/if}
							</td>
						{/if}
					{/each}

					{#if entry.id === curEditId && editValues}
						<td class="icon-col top-bot-border">
							{#if deleteError}
								<span class="error">{deleteError}</span>
							{/if}
							{#if pendingDeleteId}
								<span title="Confirm Delete">
									<CircleCheckBig
										class="clickable error"
										size={16}
										onclick={() => confirmDelete()}
									/>
								</span>
							{:else}
								<span title="Delete Entry">
									<Trash2 class="clickable" size={16} onclick={() => enableDelete()} />
								</span>
							{/if}
						</td>
					{/if}
				</tr>
			{/each}
		</tbody>
	</table>
{/if}
