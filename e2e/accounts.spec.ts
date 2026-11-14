/**
 * Two accounts of the local PDS on one browser: add one, then switch back. And the places
 * that keep accounts: sign in at one, or create an account there
 */
import network from './network.json' with {type: 'json'}
import {address, authorizeOnPds, expect, signIn, t, test} from './fixtures'

test('add a second account and switch between them', async ({page}) => {
	await signIn(page, 'alice.test')
	await signIn(page, 'bob.test')

	const accounts = page.locator('enform-accounts')
	const current = accounts.locator('enform-account-item[current]')
	await expect(accounts.locator('enform-account-item')).toHaveCount(2)
	await expect(current.getByRole('link', {name: /@bob\.test/})).toBeVisible()

	await accounts.getByRole('button', {name: t('accounts_switch_to', {actor: 'alice.test'})}).click()
	await expect(current.getByRole('link', {name: /@alice\.test/})).toBeVisible()

	// The main navigation: your profile (who you are, said), then Settings, you at its top
	await page.goto('/')
	const nav = page.getByRole('navigation', {name: t('nav_main')})
	await expect(nav.getByRole('link', {name: t('nav_profile')})).toHaveAttribute(
		'title',
		'@alice.test'
	)
	await nav.getByRole('link', {name: t('nav_settings')}).click()
	await page.waitForURL((url) => address(url).pathname === '/settings')
	await expect(page.locator('enform-settings-you').getByText(/@alice\.test/)).toBeVisible()
	// One row to switch, back to the list of every account
	await page.getByRole('link', {name: t('accounts_switch_title')}).click()
	await page.waitForURL((url) => address(url).pathname === '/settings/accounts')
	await expect(current.getByRole('link', {name: /@alice\.test/})).toBeVisible()

	// The old address of that list still opens it
	await page.goto('/#/settings/profiles')
	await page.waitForURL((url) => address(url).pathname === '/settings/accounts')
})

test('sign in at a place that keeps accounts, by picking it', async ({page}) => {
	await page.goto('/settings/accounts')
	// The e2e config lists one: the local PDS (e2e/network/app-config.mjs)
	const hosts = page.getByRole('region', {name: t('session_hosts')})
	await hosts.getByRole('button', {name: t('session_host_sign_in', {name: 'Local'})}).click()
	await page.waitForURL((url) => url.port === String(network.ports.pds))
	// The server asks which account: one of its own, by its handle
	await page.getByRole('button', {name: 'Sign in'}).click()
	await page.getByRole('textbox', {name: 'Username or Email'}).fill('alice.test')
	await authorizeOnPds(page, 'alice.test')
	await page.waitForURL(
		(url) => url.hostname === '127.0.0.1' && address(url).pathname === '/settings/accounts'
	)
	await expect(page.getByRole('link', {name: '@alice.test'}).first()).toBeVisible()
})

test('create an account at a place: its server opens on its sign-up', async ({page}) => {
	await page.goto('/settings/accounts')
	const hosts = page.getByRole('region', {name: t('session_hosts')})
	await hosts.getByRole('button', {name: t('session_host_create', {name: 'Local'})}).click()
	await page.waitForURL((url) => url.port === String(network.ports.pds))
	// Straight to choosing a name there, not to signing in
	await expect(page.getByRole('textbox', {name: 'Type your username'})).toBeVisible()
})
