import { AuthForm } from '@/features/auth'
import type { Metadata } from 'next'
import { pageMetadata } from '@/core/config/siteMetadata'

export const metadata: Metadata = pageMetadata({
  title: 'Crea un account',
  description:
    'Crea un account NexCoin gratuito e salva le tue criptovalute preferite.',
  path: '/auth/register',
})

function RegisterPage() {
  return <AuthForm mode="register" />
}

export default RegisterPage
