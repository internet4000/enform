<script lang="ts">
	// Records of one member in a space, each shown from its lexicon (or as JSON when it
	// has none); yours can be deleted
	import * as m from '#lib/paraglide/messages.js'
	import type {SpaceRecord} from '#lib/atproto/space'
	import {resolveIdentity} from '#lib/atproto/identity'
	import {resolveLexicon} from '#lib/lexicons/resolve'
	import {typeLabel} from '#lib/apps/directory'
	import RecordValue from '#lib/components/RecordValue.svelte'

	type Props = {
		records: SpaceRecord[]
		/** Deletes one of your records; without it, they are someone else's */
		ondelete?: (collection: string, rkey: string) => Promise<void>
	}

	let {records, ondelete}: Props = $props()
	let deleting = $state<string>()

	async function remove(record: SpaceRecord) {
		deleting = record.rkey
		try {
			await ondelete?.(record.collection, record.rkey)
		} finally {
			deleting = undefined
		}
	}
</script>

<enform-space-records>
	{#each records as record (`${record.collection}/${record.rkey}`)}
		<article>
			<small>{typeLabel(record.collection)}</small>
			{#await Promise.all([resolveLexicon(record.collection), resolveIdentity(record.repo)])}
				<pre>{JSON.stringify(record.value, null, 2)}</pre>
			{:then [doc, repo]}
				<RecordValue
					value={record.value}
					node={doc.defs.main.record}
					base={record.collection}
					{repo}
				/>
			{:catch}
				<pre>{JSON.stringify(record.value, null, 2)}</pre>
			{/await}
			{#if ondelete}
				<button type="button" disabled={deleting === record.rkey} onclick={() => remove(record)}
					>{m.space_delete()}</button
				>
			{/if}
		</article>
	{/each}
</enform-space-records>
