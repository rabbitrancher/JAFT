<script lang="ts">
	import { enhance } from "$app/forms";
	import { ChevronDown } from "@lucide/svelte";
	import Fuse from "fuse.js";
	import { onMount } from "svelte";
	import { formatLocalDate } from "$lib/utils/format";

	let { form, data } = $props();

	let categoriesEnforced = $state(true);

	let descriptionRequired = $state<boolean>(false);

	// on page load, if there's no local storage for if 'categories are enforced', assume they are. Additionally, if there's no local storage for if a 'description is required', assume it is not.
	onMount(() => {
		const categoriesEnforcedSaved = localStorage.getItem("categories_enforced");
		if (categoriesEnforcedSaved != null) {
			const parsedEnforcement = JSON.parse(categoriesEnforcedSaved);
			categoriesEnforced = parsedEnforcement;
		}

		const descriptionRequiredSaved = localStorage.getItem("description_required");
		if (descriptionRequiredSaved != null) {
			const parsedRequired = JSON.parse(descriptionRequiredSaved);
			descriptionRequired = parsedRequired;
		}
	});

	let category_input = $state("");
	let showCategorySuggestions = $state(false);

	/**
	 * Derives an array of category suggestions based on the user's input.
	 *
	 * The suggestions are filtered from the list of available categories,
	 * and are sorted alphabetically. The filter is case-insensitive,
	 * meaning it will match categories regardless of the case of the input.
	 */
	let category_suggestions = $derived(
		data.categories
			.filter((c: string) => c.toLowerCase().includes(category_input.toLowerCase()))
			.sort(),
	);

	/**
	 * Handles selection of a category suggestion.
	 *
	 * @param {string} value The selected category suggestion.
	 */
	function selectCategory(value: string) {
		category_input = value;
		showCategorySuggestions = false;
	}

	let description_input = $state("");
	let showDescriptionSuggestions = $state(false);

	/**
	 * A Fuse for searching description suggestions.
	 */
	const descFuse = $derived(new Fuse(data.descriptions, { threshold: 0.4 }));

	/**
	 * Holds closest descriptions to the input
	 */
	let description_suggestions = $derived(
		description_input.length > 0
			? descFuse
					.search(description_input)
					// only closest 5
					.slice(0, 5)
					.map((r) => r.item)
			: [],
	);

	/**
	 * Handles selection of a description suggestion.
	 *
	 * @param {string} value The selected description suggestion.
	 */
	function selectDescription(value: string) {
		description_input = value;
		showDescriptionSuggestions = false;
	}

	// Default date to today. The server can be in another time zone, so the browser sets it on load.
	let today = $state("");
	onMount(() => {
		today = formatLocalDate(new Date());
	});

	type entryTypes = "expense" | "income" | "transfer";
	let entryType = $state<entryTypes>();

	const accounts = $derived(data.accounts);
	let accountId = $state<number>();
</script>

<form method="POST" class="hero entry-form" use:enhance>
	<div class="field">
		<label for="amount">Amount:</label>
		<input type="number" id="amount" name="amount" placeholder="($)" step="0.01" required />
	</div>

	<div class="field">
		<label for="type">Type:</label>
		<select id="type" name="type" required bind:value={entryType}>
			<option value="expense">Expense</option>
			<option value="income">Income</option>
			<option value="transfer">Transfer</option>
		</select>
	</div>

	<!-- use a hidden field to transfer browser data (localStorage) to the server -->
	<input type="hidden" name="categories_enforced" value={categoriesEnforced} />

	<div class="field">
		<label for="account">
			{#if entryType !== "transfer"}Account:{:else}From Account:{/if}
		</label>
		<select id="account" name="account" bind:value={accountId}>
			{#each accounts as account (account.id)}
				<option value={account.id}>{account.name}</option>
			{/each}
		</select>
		{#if entryType === "transfer"}
			<label for="target-account">Into Account:</label>
			<select id="target-account" name="target-account">
				{#each accounts.filter((a) => a.id !== accountId) as account (account.id)}
					<option value={account.id}>{account.name}</option>
				{/each}
			</select>
			<input type="hidden" name="category" value="Transfer" />
		{:else}
			<label for="category">Category:</label>
			<div class="autocomplete">
				<input
					type="text"
					id="category"
					name="category"
					bind:value={category_input}
					onfocus={() => (showCategorySuggestions = true)}
					onblur={() => (showCategorySuggestions = false)}
					autocomplete="off"
					required
				/>

				<ChevronDown class="dropdown-arrow" size={14} strokeWidth="3.2" />

				{#if showCategorySuggestions && category_suggestions.length > 0}
					<ul class="suggestions">
						{#each category_suggestions as suggestion (suggestion)}
							<li>
								<button type="button" onmousedown={() => selectCategory(suggestion)}>
									{suggestion}
								</button>
							</li>
						{/each}
					</ul>
				{/if}
			</div>
		{/if}
	</div>

	<div class="field">
		<label for="description">Description:</label>
		<div class="autocomplete">
			<input
				type="text"
				id="description"
				name="description"
				bind:value={description_input}
				onfocus={() => (showDescriptionSuggestions = true)}
				onblur={() => (showDescriptionSuggestions = false)}
				autocomplete="off"
				required={descriptionRequired}
			/>
			{#if showDescriptionSuggestions && description_suggestions.length > 0}
				<ul class="suggestions">
					{#each description_suggestions as suggestion (suggestion)}
						<li>
							<button
								type="button"
								// use onmousedown because onBlur() would actually stop happening before on click takes effect, meaning nothing would be selected
								onmousedown={() => selectDescription(suggestion)}
							>
								{suggestion}
							</button>
						</li>
					{/each}
				</ul>
			{/if}
		</div>
	</div>

	<div class="field">
		<label for="notes">Notes:</label>
		<textarea id="notes" name="notes" placeholder="Any extra details..."></textarea>
	</div>

	<div class="field">
		<label for="date">Date:</label>
		<input type="date" id="date" name="date" defaultValue={today} required />
	</div>

	<button type="submit" class="button">Save Entry</button>

	{#if form?.success}
		<p class="success">Entry saved!</p>
	{:else if form?.error}
		<p class="error">{form.error}</p>
	{/if}
</form>
