'use client'

import { useEffect } from 'react'
import { useSession } from 'next-auth/react'
import { usePathname, useRouter } from 'next/navigation'

const PUBLIC_PATHS = ['/login', '/reset-password', '/change-password']

export default function MustChangePasswordGuard() {
  const { data: session, status } = useSession()
  const pathname = usePathname()
  const router = useRouter()

  const mustChange = Boolean((session?.user as any)?.mustChangePassword)

  useEffect(() => {
    if (status !== 'authenticated' || !mustChange) return
    if (PUBLIC_PATHS.some((p) => pathname?.startsWith(p))) return
    router.replace('/change-password')
  }, [status, mustChange, pathname, router])

  return null
}
