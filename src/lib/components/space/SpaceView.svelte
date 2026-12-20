<script lang="ts">
	// A space: whose it is and which app's, your records in it (from your server), and,
	// once you allow it, its members' (each from their own server). New records follow
	// the lexicons of the collections its type lists
	import {untrack} from 'svelte'
	import type {OAuthSession} from '@atproto/oauth-client-browser'
	import * as m from '#lib/paraglide/messages.js'
	import {auth} from '#lib/auth/session.svelte'
	import {allowsSpacesSelf, isDeclaredSpace} from '#lib/auth/scopes'
	import {
		createSpaceRecord,
		deleteSpaceRecord,
		listMyRecords,
		listWriterRecords,
		listWriters,
		type Space,
		type SpaceRecord
	} from '#lib/atproto/space'
	import {XrpcError} from '#lib/atproto/xrpc'
	import {resolveLexicon} from '#lib/lexicons/resolve'
	import type {LexiconDoc} from '#lib/lexicons/types'
	import {appInfo, typeLabel} from '#lib/apps/directory'
	import {namespaceOf} from '#lib/apps/names'
	import {appPath} from '#lib/paths'
	import IdentityChip from '#lib/components/IdentityChip.svelte'
	import RecordForm from '#lib/components/form/RecordForm.svelte'
	import SpaceRecords from './SpaceRecords.svelte'

	let {space, session}: {space: Space; session: OAuthSession} = $props()

	let app = $derived(appInfo(namespaceOf(space.type)))
	let type = $derived(typeLabel(space.type))
	let declared = $derived(isDeclaredSpace(space.type))

	/** The collections the space's type lists, from its lexicon */
	let collections = $derived(
		resolveLexicon(space.type)
			.then((doc) => (doc.defs.main as {collections?: string[]}).collections ?? [])
			.catch(() => [] as string[])
	)

	type Member = {writer: string; records: SpaceRecord[]}

	/** What a read gave: nothing yet, its result, or why it failed */
	type Read<T> = {value?: T; error?: unknown}

	let mine = $state<Read<SpaceRecord[]>>()
	let everyone = $state<Read<Member[]>>()

	/** Members' records, each from their own server */
	const readEveryone = async (): Promise<Member[]> => {
		const writers = (await listWriters(session, space)).filter((writer) => writer !== session.did)
		return Promise.all(
			writers.map(async (writer) => ({
				writer,
				records: await listWriterRecords(session, space, writer)
			}))
		)
	}

	let reads = 0

	/** Reads what the permissions given so far allow; a later read wins over an earlier one */
	function load() {
		const read = ++reads
		const settle = <T,>(promise: Promise<T>, set: (result: Read<T>) => void) =>
			promise.then(
				(value) => read === reads && set({value}),
				(error) => read === reads && set({error})
			)
		if (allowsSpacesSelf(auth.scope)) {
			mine ??= {}
			settle(listMyRecords(session, space), (result) => (mine = result))
		}
		if (auth.canReadSpace(space)) {
			everyone ??= {}
			settle(readEveryone(), (result) => (everyone = result))
		}
	}

	$effect(() => {
		void auth.scope
		untrack(load)
	})

	let creating = $state<LexiconDoc>()
	let asking = $state(false)

	const refused = (err: unknown) =>
		err instanceof XrpcError &&
		['AccountNotAuthorized', 'NotAuthorized', 'SpaceNotFound', 'AppNotAuthorized'].includes(
			err.error ?? ''
		)

	async function step(authorize: () => Promise<unknown>) {
		asking = true
		try {
			await authorize()
		} finally {
			asking = false
		}
	}

	async function create(collection: string, value: Record<string, unknown>) {
		const allowed = await auth.authorizeSpaceWrite(space, collection, 'create')
		await createSpaceRecord(allowed, space, collection, value)
		creating = undefined
		load()
	}

	async function remove(collection: string, rkey: string) {
		const allowed = await auth.authorizeSpaceWrite(space, collection, 'delete')
		await deleteSpaceRecord(allowed, space, collection, rkey)
		load()
	}
</script>

<enform-space>
	<h1>{type} · {space.key}</h1>
	<p>
		{m.space_in_app({type, app: app.name})} · <a href={appPath(app.domain)}>{app.domain}</a>
	</p>
	<p><small>{m.space_key({key: space.key})}</small></p>
	<section aria-labelledby="whose">
		<h2 id="whose">{m.space_whose()}</h2>
		<IdentityChip actor={space.authority} />
	</section>

	<section aria-labelledby="yours">
		<h2 id="yours">{m.space_yours()}</h2>
		{#if !mine}
			<button type="button" disabled={asking} onclick={() => step(() => auth.authorizeSpacesSelf())}
				>{m.spaces_show()}</button
			>
			<p><small>{m.spaces_show_hint()}</small></p>
		{:else}
			{#if mine.error}
				<p role="alert">{m.space_failed({error: String((mine.error as Error).message)})}</p>
			{:else if !mine.value}
				<p><small>{m.collection_loading()}</small></p>
			{:else if mine.value.length}
				<SpaceRecords records={mine.value} ondelete={remove} />
			{:else}
				<p>{m.space_yours_none()}</p>
			{/if}
		{/if}
		{#await collections then listed}
			{#if creating}
				{@const doc = creating}
				<RecordForm
					lexicon={doc}
					submitLabel={m.space_new({type: typeLabel(doc.id)})}
					onsubmit={(value) => create(doc.id, value)}
				>
					{#snippet submitHint()}
						{#if !auth.canWriteSpace(space, doc.id, 'create')}
							<small
								>{declared
									? m.space_write_hint_type({action: m.action_create(), type})
									: m.space_write_hint({action: m.action_create()})}</small
							>
						{/if}
					{/snippet}
				</RecordForm>
			{:else}
				{#each listed as collection (collection)}
					<button type="button" onclick={async () => (creating = await resolveLexicon(collection))}
						>{m.space_new({type: typeLabel(collection)})}</button
					>
				{/each}
			{/if}
		{/await}
	</section>

	<section aria-labelledby="everyone">
		<h2 id="everyone">{m.space_everyone()}</h2>
		{#if !everyone}
			<button
				type="button"
				disabled={asking}
				onclick={() => step(() => auth.authorizeSpaceRead(space))}>{m.space_everyone_show()}</button
			>
			<p>
				<small>{declared ? m.space_everyone_hint_type({type}) : m.space_everyone_hint()}</small>
			</p>
		{:else}
			{#if everyone.error}
				<p role="alert">
					{refused(everyone.error)
						? m.space_refused()
						: m.space_failed({error: String((everyone.error as Error).message)})}
				</p>
			{:else if !everyone.value}
				<p><small>{m.collection_loading()}</small></p>
			{:else}
				{#each everyone.value as { writer, records } (writer)}
					<article>
						<IdentityChip actor={writer} size="small" />
						<SpaceRecords {records} />
					</article>
				{:else}
					<p>{m.space_everyone_none()}</p>
				{/each}
			{/if}
		{/if}
	</section>
</enform-space>
