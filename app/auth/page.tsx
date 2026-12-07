'use client';

import { useSearchParams } from 'next/navigation';

import AuthForm from '@/app/components/auth/AuthForm';

export default function AuthPage() {
  const mode = useSearchParams().get('mode') === 'signup' ? 'signup' : 'signin';
  return <AuthForm mode={mode} />;
}
