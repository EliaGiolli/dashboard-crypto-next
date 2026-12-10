import { AuthForm } from '@/features/auth'
import type { Metadata } from 'next'
import { pageMetadata } from '@/core/config/siteMetadata'

export const metadata: Metadata = pageMetadata({
  title: 'Accedi',
  description:
    'Accedi al tuo account NexCoin per ritrovare le tue criptovalute preferite.',
  path: '/auth/login',
})

function LoginPage() {
  return <AuthForm mode="login" />
}

export default LoginPage
