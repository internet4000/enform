<script lang="ts">
	// Spaces: records only their members read (docs/spaces.md). As the account you act
	// as (a profile on this device has none): the spaces you are in, and one opened from
	// its address (?space=)
	import {goto} from '$app/navigation'
	import * as m from '#lib/paraglide/messages.js'
	import {shownUrl} from '#lib/where.svelte'
	import {auth} from '#lib/auth/session.svelte'
	import {allowsSpacesSelf} from '#lib/auth/scopes'
	import {listMySpaces, parseSpace} from '#lib/atproto/space'
	import {appInfo, typeLabel} from '#lib/apps/directory'
	import {namespaceOf} from '#lib/apps/names'
	import IdentityChip from '#lib/components/IdentityChip.svelte'
	import SpaceView from '#lib/components/space/SpaceView.svelte'
	import {inApp} from '#lib/paths'

	let address = $derived(shownUrl().searchParams.get('space') ?? '')
	let space = $derived(address ? parseSpace(address) : undefined)
	let session = $derived(auth.local ? undefined : auth.session)
	let listing = $derived(
		session && allowsSpacesSelf(auth.scope) ? listMySpaces(session) : undefined
	)

	let typed = $state('')
	let invalid = $state(false)
	let asking = $state(false)

	const spacePath = (uri: string) => inApp(`/spaces?space=${encodeURIComponent(uri)}`)

	async function open(event: SubmitEvent) {
		event.preventDefault()
		const found = parseSpace(typed)
		invalid = !found
		if (found) await goto(spacePath(found.uri))
	}

	async function show() {
		asking = true
		try {
			await auth.authorizeSpacesSelf()
		} finally {
			asking = false
		}
	}
</script>

<svelte:head><title>{space ? `${space.key} · ` : ''}{m.spaces_title()}</title></svelte:head>

<enform-page>
	{#if space && session}
		{#key space.uri}
			<SpaceView {space} {session} />
		{/key}
	{:else}
		<h1>{m.spaces_title()}</h1>
		<p>{m.spaces_intro()}</p>
		{#if address && !space}
			<p role="alert">{m.spaces_open_invalid()}</p>
		{/if}
		{#if auth.local}
			<p>{m.spaces_local()}</p>
		{:else if !session}
			<p><a href={inApp('/settings/accounts')}>{m.spaces_sign_in()}</a></p>
		{:else}
			<section aria-labelledby="mine">
				<h2 id="mine">{m.person_spaces()}</h2>
				{#if !listing}
					<button type="button" onclick={show} disabled={asking}>{m.spaces_show()}</button>
					<p><small>{m.spaces_show_hint()}</small></p>
				{:else}
					{#await listing}
						<p><small>{m.collection_loading()}</small></p>
					{:then spaces}
						{#if spaces.length}
							<ul>
								{#each spaces as each (each.uri)}
									{@const app = appInfo(namespaceOf(each.type))}
									<li>
										<a href={spacePath(each.uri)}>
											<strong>{typeLabel(each.type)} · {each.key}</strong>
										</a>
										<small>{m.space_in_app({type: typeLabel(each.type), app: app.name})}</small>
										<IdentityChip actor={each.authority} size="small" />
									</li>
								{/each}
							</ul>
						{:else}
							<p>{m.spaces_none()}</p>
						{/if}
					{:catch err}
						<p role="alert">{m.space_failed({error: err.message})}</p>
					{/await}
				{/if}
			</section>
			<form onsubmit={open}>
				<label>
					{m.spaces_open_label()}
					<input
						type="text"
						bind:value={typed}
						placeholder="at:space/…"
						autocomplete="off"
						spellcheck="false"
						aria-invalid={invalid || undefined}
					/>
				</label>
				<button type="submit">{m.spaces_open_submit()}</button>
				{#if invalid}<p role="alert">{m.spaces_open_invalid()}</p>{/if}
			</form>
		{/if}
	{/if}
</enform-page>
