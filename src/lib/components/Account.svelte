<script lang="ts">
	// The current account and what it has allowed enform to do, every account signed in
	// on this browser, and signing in (another) one
	import * as m from '#lib/paraglide/messages.js'
	import {auth} from '#lib/auth/session.svelte'
	import {grants} from '#lib/auth/describe'
	import GrantText from '#lib/components/GrantText.svelte'
	import {actorName, repoPath} from '#lib/paths'
	import AccountList from './AccountList.svelte'
	import SignIn from './SignIn.svelte'

	let {returnTo}: {returnTo?: string} = $props()

	let granted = $derived(grants(auth.scope))
</script>

<enform-account signed-in={!!auth.session || undefined}>
	{#if auth.session}
		{@const actor = auth.identity ? actorName(auth.identity) : auth.session.did}
		<p>{m.account_signed_in_as()} <a href={repoPath(actor)}>@{actor}</a></p>
		<h3>{m.account_permissions()}</h3>
		<ul>
			<li>{m.account_permission_identity()}</li>
			{#each granted as grant, index (index)}
				<li><GrantText {grant} /></li>
			{/each}
		</ul>
		<p><small>{m.account_permissions_hint()}</small></p>
	{/if}
	{#if auth.accounts.length}
		<h3>{m.accounts_switch_title()}</h3>
		<AccountList />
	{/if}
	{#if auth.ready}
		{#if auth.session}<h3>{m.accounts_add()}</h3>{/if}
		<SignIn {returnTo} adding={!!auth.session} />
	{/if}
</enform-account>
