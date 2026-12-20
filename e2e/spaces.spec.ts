/**
 * Spaces (docs/spaces.md): records only their members read. A member sees the space
 * among theirs, their own records from their server, the others' once they allow it
 * (each read from its writer's server with the authority's credential), and writes
 * their own with forms from the lexicons the space's type lists. Someone outside it is
 * refused by whose space it is.
 */
import {approvePopup, expect, signIn, t, test} from './fixtures'
import {readFileSync} from 'node:fs'

/** The club's address, as the network made it (e2e/network.mjs) */
const club = () =>
	JSON.parse(readFileSync(new URL('./.network/endpoints.json', import.meta.url), 'utf8')).spaces
		.club as string

test('a member reads a space, writes and deletes their own record in it', async ({page}, info) => {
	await signIn(page, 'bob.test')
	await page.goto('/@bob.test')
	await page.getByRole('link', {name: t('person_spaces_link')}).click()

	// Which spaces: asked for when wanted
	await approvePopup(
		page,
		'bob.test',
		() => page.getByRole('button', {name: t('spaces_show')}).click(),
		{trust: true}
	)
	await page.getByRole('link', {name: 'Club · club'}).click()
	await expect(page.getByRole('heading', {name: 'Club · club', level: 1})).toBeVisible()
	const whose = page.getByRole('region', {name: t('space_whose')})
	await expect(whose.getByText('@alice.test')).toBeVisible()

	const yours = page.getByRole('region', {name: t('space_yours')})
	await expect(yours.getByText('Glad to be in')).toBeVisible()

	// The others' records: read from their server, once allowed
	const everyone = page.getByRole('region', {name: t('space_everyone')})
	await approvePopup(
		page,
		'bob.test',
		() => everyone.getByRole('button', {name: t('space_everyone_show')}).click(),
		{trust: true}
	)
	await expect(everyone.getByText('Welcome to the club')).toBeVisible()
	await expect(everyone.getByText('@alice.test')).toBeVisible()

	// A note of one's own, from its lexicon, then deleted
	const text = `In the club ${info.project.name} ${Date.now()}`
	await yours.getByRole('button', {name: t('space_new', {type: 'Note'})}).click()
	await yours.getByRole('textbox', {name: t('field_text'), exact: true}).fill(text)
	await approvePopup(
		page,
		'bob.test',
		() => yours.getByRole('button', {name: t('space_new', {type: 'Note'})}).click(),
		{trust: true}
	)
	const note = yours.getByRole('article').filter({hasText: text})
	await expect(note).toBeVisible()
	await approvePopup(
		page,
		'bob.test',
		() => note.getByRole('button', {name: t('space_delete')}).click(),
		{trust: true}
	)
	await expect(note).toHaveCount(0)
	await expect(yours.getByText('Glad to be in')).toBeVisible()
})

test('someone outside a space opens its address and is refused, never shown it', async ({page}) => {
	await signIn(page, 'statusphere.test')
	await page.goto('/spaces')
	await page.getByRole('textbox', {name: t('spaces_open_label')}).fill(club())
	await page.getByRole('button', {name: t('spaces_open_submit')}).click()
	const everyone = page.getByRole('region', {name: t('space_everyone')})
	await approvePopup(
		page,
		'statusphere.test',
		() => everyone.getByRole('button', {name: t('space_everyone_show')}).click(),
		{trust: true}
	)
	await expect(everyone.getByText(t('space_refused'))).toBeVisible()
	await expect(page.getByText('Welcome to the club')).toHaveCount(0)
})
