<script lang="ts">
	// Every account on this browser, from the rail: so you see at a glance that you are
	// signed in to others, and switch in one step (as Bluesky's). Your accounts on their
	// servers, then your profiles on this device; the one you act as marked. Signing out,
	// removing and adding are in Settings' Switch account.
	import * as m from '#lib/paraglide/messages.js'
	import {auth} from '#lib/auth/session.svelte'
	import {profileAvatar} from '#lib/atproto/profile'
	import {localIdentity} from '#lib/atproto/identity'
	import {listProfiles, type LocalProfile} from '#lib/local/store'
	import {actorName, inApp} from '#lib/paths'
	import Icon from './Icon.svelte'

	const id = $props.id()
	let menu = $state<HTMLElement>()
	let profiles = $state<LocalProfile[]>([])
	let failed = $state<string>()

	async function load() {
		profiles = await listProfiles().catch(() => [])
	}
	load()

	let count = $derived(auth.accounts.length + profiles.length)

	async function use(action: () => Promise<void>) {
		failed = undefined
		try {
			await action()
			menu?.hidePopover()
		} catch (err) {
			failed = (err as Error).message
		}
	}
</script>

{#snippet face(label: string, avatar: Promise<string | undefined> | undefined)}
	<enform-avatar>
		{#await avatar then src}
			{#if src}<img {src} alt="" loading="lazy" />{:else}{label
					.replace(/^@/, '')
					.charAt(0)
					.toUpperCase()}{/if}
		{/await}
	</enform-avatar>
{/snippet}

<button
	type="button"
	popovertarget="{id}-accounts"
	style:anchor-name="--{id}-accounts"
	aria-label={m.accounts_switch_title()}
	title={m.accounts_switch_title()}
>
	<Icon name="accounts" />
	<span>{m.accounts_switch_title()}</span>
	{#if count > 1}<small>{count}</small>{/if}
</button>
<enform-menu
	id="{id}-accounts"
	popover="auto"
	style:position-anchor="--{id}-accounts"
	bind:this={menu}
	ontoggle={(event: Event) => {
		if ((event as ToggleEvent).newState === 'open') load()
	}}
>
	<ul>
		{#each auth.accounts as account (account.did)}
			{@const actor = account.identity ? actorName(account.identity) : account.did}
			{@const current = !auth.local && account.did === auth.did}
			<li>
				<button
					type="button"
					aria-current={current || undefined}
					disabled={current}
					aria-label={current ? undefined : m.accounts_switch_to({actor: `@${actor}`})}
					onclick={() => use(() => auth.switchTo(account.did))}
				>
					{@render face(actor, account.identity ? profileAvatar(account.identity) : undefined)}
					<span>
						@{actor}
						<small
							>{current
								? m.accounts_current()
								: account.identity?.pds
									? new URL(account.identity.pds).host
									: ''}</small
						>
					</span>
				</button>
			</li>
		{/each}
		{#each profiles as profile (profile.id)}
			{@const actor = actorName(localIdentity(profile))}
			{@const current = auth.local?.id === profile.id}
			<li>
				<button
					type="button"
					aria-current={current || undefined}
					disabled={current}
					aria-label={current ? undefined : m.accounts_switch_to({actor: profile.name})}
					onclick={() => use(() => auth.useLocal(profile))}
				>
					{@render face(profile.name, undefined)}
					<span>
						{profile.name}
						<small>{current ? m.accounts_current() : m.accounts_on_device()}</small>
					</span>
				</button>
			</li>
		{/each}
		<li>
			<a href={inApp('/settings/accounts')} onclick={() => menu?.hidePopover()}>
				{m.accounts_add()}
			</a>
		</li>
	</ul>
	{#if failed}<p role="alert">{failed}</p>{/if}
</enform-menu>
