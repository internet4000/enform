<script lang="ts">
	// Sign in with a handle, identity only: the first account, or another one. Or at a
	// place that keeps accounts (app.json hosts): sign in there, or create an account there
	import {page} from '$app/state'
	import app from '#lib/config/app.json' with {type: 'json'}
	import * as m from '#lib/paraglide/messages.js'
	import {auth} from '#lib/auth/session.svelte'
	import {addressOf, hrefOf} from '#lib/paths'

	let {returnTo, adding = false}: {returnTo?: string; adding?: boolean} = $props()

	let handle = $state('')
	let pending = $state(false)
	let failed = $state<string>()
	const id = $props.id()

	const hosts = app.hosts.list

	async function go(input: string, create = false) {
		pending = true
		failed = undefined
		try {
			const back = returnTo ?? hrefOf(addressOf(page.url))
			await auth.addAccount(input, back, create)
		} catch (err) {
			failed = (err as Error).message
			pending = false
		}
	}

	function signIn(event: SubmitEvent) {
		event.preventDefault()
		go(handle.trim().replace(/^@/, ''))
	}
</script>

<enform-sign-in adding={adding || undefined}>
	<p>{adding ? m.accounts_add_hint() : m.session_sign_in_hint()}</p>
	<form onsubmit={signIn}>
		<label>
			{m.session_handle_label()}
			<input
				type="text"
				bind:value={handle}
				placeholder={m.session_handle_placeholder()}
				autocapitalize="off"
				autocomplete="username"
				spellcheck="false"
				inputmode="email"
				enterkeyhint="go"
				required
			/>
		</label>
		<button type="submit" disabled={pending} aria-busy={pending}>
			{adding ? m.accounts_add_submit() : m.session_sign_in()}
		</button>
	</form>
	<section aria-labelledby="{id}-hosts">
		<h3 id="{id}-hosts">{m.session_hosts()}</h3>
		<ul>
			{#each hosts as host (host.server)}
				<li>
					<a href={host.site} target="_blank" rel="noopener">{host.name}</a>
					<small>{new URL(host.server).host}</small>
					<span>
						<button
							type="button"
							disabled={pending}
							aria-label={m.session_host_sign_in({name: host.name})}
							onclick={() => go(host.server)}>{m.session_sign_in()}</button
						>
						<button
							type="button"
							disabled={pending}
							aria-label={m.session_host_create({name: host.name})}
							onclick={() => go(host.server, true)}>{m.session_create()}</button
						>
					</span>
				</li>
			{/each}
		</ul>
		<p><small>{m.session_hosts_hint()}</small></p>
	</section>
	{#if failed}<p role="alert">{failed}</p>{/if}
</enform-sign-in>
