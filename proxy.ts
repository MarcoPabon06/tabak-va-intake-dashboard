import { withAuth } from 'next-auth/middleware'
import { NextResponse } from 'next/server'

export default withAuth(
  function middleware(req) {
    const token = req.nextauth.token as any
    const pathname = req.nextUrl.pathname

    const role = token?.role || 'regular'
    const perms = token?.permissions

    // Force password change before allowing access to any dashboard route
    if (token?.mustChangePassword && !pathname.startsWith('/change-password')) {
      return NextResponse.redirect(new URL('/change-password', req.url))
    }

    // Superadmins and Master users have unrestricted access
    if (role === 'master' || role === 'superadmin') {
      return NextResponse.next()
    }

    // Daily Entry and Excel Import routes
    if (pathname.startsWith('/entry') || pathname.startsWith('/import')) {
      const canManageEntry = role === 'admin' ? (perms?.canManageDailyEntry ?? true) : Boolean(perms?.canManageDailyEntry)
      if (!canManageEntry) {
        return NextResponse.redirect(new URL('/dashboard', req.url))
      }
    }

    // QA Entry route (Superadmins, QAs, and Admins with canPerformQA only)
    if (pathname.startsWith('/qa-entry')) {
      const canPerformQA = role === 'qa' || (role === 'admin' && (perms?.canPerformQA ?? true))
      if (!canPerformQA) {
        return NextResponse.redirect(new URL('/dashboard', req.url))
      }
    }

    // Apps Team route is outside QA scope (VA & SSD only)
    if (pathname.startsWith('/apps-team') && role === 'qa') {
      return NextResponse.redirect(new URL('/dashboard', req.url))
    }

    // User Management route
    if (pathname.startsWith('/users')) {
      if (!perms?.canManageUsers) {
        return NextResponse.redirect(new URL('/dashboard', req.url))
      }
    }

    // Settings route
    if (pathname.startsWith('/settings')) {
      if (!perms?.canChangeSettings) {
        return NextResponse.redirect(new URL('/dashboard', req.url))
      }
    }

    return NextResponse.next()
  },
  {
    callbacks: {
      authorized: ({ token }) => !!token,
    },
  }
)

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/va-tracker/:path*',
    '/ssd-tracker/:path*',
    '/apps-team/:path*',
    '/entry/:path*',
    '/users/:path*',
    '/import/:path*',
    '/settings/:path*',
    '/qa/:path*',
    '/qa-entry/:path*',
    '/coaching/:path*',
    '/time-off/:path*',
    '/guide/:path*',
    '/change-password/:path*',
  ],
}
