import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// The Server Functions pull in Better Auth and Prisma; they are covered by the
// integration suite. Here only what the form renders is under test.
const { loginAction, registerAction } = vi.hoisted(() => ({
  loginAction: vi.fn(),
  registerAction: vi.fn(),
}))

vi.mock('../actions', () => ({ loginAction, registerAction }))

import { AuthForm } from './AuthForm'

beforeEach(() => {
  loginAction.mockReset()
  registerAction.mockReset()
})

/** "Password" alone, not "Conferma password". */
const passwordField = () => screen.getByLabelText('Password', { exact: true })

describe('AuthForm', () => {
  it('renders the login variant with a link to registration', () => {
    render(<AuthForm mode="login" />)

    expect(
      screen.getByRole('heading', { name: 'Accedi al tuo account' })
    ).toBeInTheDocument()
    expect(screen.queryByLabelText('Conferma password')).not.toBeInTheDocument()
    expect(passwordField()).toHaveAttribute('autocomplete', 'current-password')
    expect(screen.getByRole('link', { name: 'Registrati' })).toHaveAttribute(
      'href',
      '/auth/register'
    )
  })

  it('renders the register variant with a confirmation field', () => {
    render(<AuthForm mode="register" />)

    expect(
      screen.getByRole('heading', { name: 'Crea il tuo account' })
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Conferma password')).toBeInTheDocument()
    expect(passwordField()).toHaveAttribute('autocomplete', 'new-password')
    expect(screen.getByRole('link', { name: 'Vai al login' })).toHaveAttribute(
      'href',
      '/auth/login'
    )
  })

  it('starts with no errors and nothing marked invalid', () => {
    render(<AuthForm mode="register" />)

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    // Not getAllByRole('textbox'): password inputs have no ARIA role.
    const fields = [
      screen.getByLabelText('Email'),
      passwordField(),
      screen.getByLabelText('Conferma password'),
    ]
    for (const field of fields) {
      expect(field).toHaveAttribute('aria-invalid', 'false')
      expect(field).not.toHaveAttribute('aria-describedby')
    }
  })

  // Each message must be announced (role="alert") and tied to its input
  // (aria-describedby), or a screen reader user hears "invalid" with no reason.
  it('announces each field error and links it to its input', async () => {
    const user = userEvent.setup()
    render(<AuthForm mode="register" />)

    await user.type(screen.getByLabelText('Email'), 'not-an-email')
    await user.type(passwordField(), 'short')
    await user.type(screen.getByLabelText('Conferma password'), 'other')
    await user.click(screen.getByRole('button', { name: 'Registrati' }))

    const fields = [
      [screen.getByLabelText('Email'), 'Invalid email'],
      [passwordField(), 'Password must be at least 6 characters'],
      [screen.getByLabelText('Conferma password'), 'Passwords do not match'],
    ] as const

    for (const [input, message] of fields) {
      await waitFor(() => expect(input).toHaveAttribute('aria-invalid', 'true'))
      expect(input).toHaveAccessibleDescription(message)
    }

    expect(screen.getAllByRole('alert')).toHaveLength(3)
    expect(registerAction).not.toHaveBeenCalled()
  })

  it('shows an error returned by the Server Function under the password', async () => {
    loginAction.mockResolvedValue({ error: 'Email o password non corretti.' })

    const user = userEvent.setup()
    render(<AuthForm mode="login" />)

    await user.type(screen.getByLabelText('Email'), 'user@example.com')
    await user.type(passwordField(), 'correct-horse')
    await user.click(screen.getByRole('button', { name: 'Accedi' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Email o password non corretti.'
    )
    expect(passwordField()).toHaveAccessibleDescription(
      'Email o password non corretti.'
    )
  })

  it('disables the submit button and says so while the request is pending', async () => {
    let finish: (value: undefined) => void = () => {}
    registerAction.mockReturnValue(new Promise((resolve) => (finish = resolve)))

    const user = userEvent.setup()
    render(<AuthForm mode="register" />)

    await user.type(screen.getByLabelText('Email'), 'user@example.com')
    await user.type(passwordField(), 'correct-horse')
    await user.type(screen.getByLabelText('Conferma password'), 'correct-horse')
    await user.click(screen.getByRole('button', { name: 'Registrati' }))

    const pending = await screen.findByRole('button', {
      name: 'Registrazione in corso...',
    })
    expect(pending).toBeDisabled()

    finish(undefined)
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Registrati' })).toBeEnabled()
    )
  })
})
