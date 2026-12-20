<script lang="ts">
	// A permission granted to enform, in plain words
	import * as m from '#lib/paraglide/messages.js'
	import type {Grant} from '#lib/auth/describe'

	let {grant}: {grant: Grant} = $props()

	const actionNames: Record<string, () => string> = {
		create: m.action_create,
		update: m.action_update,
		delete: m.action_delete
	}
	const named = (actions: string[]) => actions.map((a) => actionNames[a]?.() ?? a).join(', ')
</script>

{#if grant.kind === 'repo'}
	{grant.collections.includes('*')
		? m.account_permission_repo_all({actions: named(grant.actions)})
		: m.account_permission_repo({
				actions: named(grant.actions),
				collections: grant.collections.join(', ')
			})}
{:else if grant.kind === 'identity'}
	{m.account_permission_handle()}
{:else if grant.kind === 'space'}
	{#if grant.actions.includes('read')}
		{m.account_permission_space_read()}
	{:else if grant.actions.includes('read_self')}
		{m.account_permission_space_self()}
	{:else}
		{m.account_permission_space_write({actions: named(grant.actions)})}
	{/if}
{:else}
	{m.account_permission_blob({accept: grant.accept.join(', ')})}
{/if}
