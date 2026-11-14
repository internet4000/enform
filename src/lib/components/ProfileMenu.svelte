<script lang="ts">
	// A person's page, to share: its link (the system's share sheet where there is one,
	// else copied), or how to embed all their apps on any web page (docs/embed.md)
	import * as m from '#lib/paraglide/messages.js'
	import EmbedDialog from './app/EmbedDialog.svelte'

	let {actor, name}: {actor: string; name: string} = $props()
	const id = $props.id()
	let menu = $state<HTMLElement>()
	let embed = $state<EmbedDialog>()
	let copied = $state(false)

	async function share() {
		const url = location.href
		if (navigator.share) {
			await navigator.share({title: name, url}).catch(() => {})
			menu?.hidePopover()
		} else {
			await navigator.clipboard.writeText(url)
			copied = true
			setTimeout(() => (copied = false), 1500)
		}
	}
</script>

<button
	type="button"
	popovertarget="{id}-profile"
	style:anchor-name="--{id}-profile"
	aria-label={m.profile_menu({actor: `@${actor}`})}
	title={m.record_menu()}>⋯</button
>
<enform-menu
	id="{id}-profile"
	popover="auto"
	style:position-anchor="--{id}-profile"
	bind:this={menu}
>
	<ul>
		<li>
			<button type="button" onclick={share}>
				{copied ? m.record_shared() : m.profile_share_link()}
			</button>
		</li>
		<li>
			<button
				type="button"
				onclick={() => {
					menu?.hidePopover()
					embed?.open()
				}}>{m.profile_share_embed()}</button
			>
		</li>
	</ul>
</enform-menu>
<EmbedDialog bind:this={embed} {actor} />
