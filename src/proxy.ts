import { auth } from '@/lib/auth';
import { NextResponse } from 'next/server';
import {
    canEditModule,
    canViewModule,
    getFirstAllowedPath,
    getModuleKeyForPathname,
    isMobileUserAgent,
    isSuperAdminRole,
    type PermissionsMap,
} from '@/lib/permissions';

export default auth((req) => {
    const { pathname, searchParams } = req.nextUrl;
    const isLoggedIn = !!req.auth?.user?.id;
    const userId = req.auth?.user?.id as string | undefined;
    const user = req.auth?.user as any;
    const roles: string[] = Array.isArray(user?.roles) ? user.roles : [];
    const superAdmin = isSuperAdminRole(roles);
    const canAccessWeb: boolean = superAdmin ? true : user?.canAccessWeb !== false;
    const canAccessMobile: boolean = superAdmin ? true : user?.canAccessMobile !== false;
    const permissions: PermissionsMap | null = user?.permissions || null;
    const isMobileDevice = isMobileUserAgent(req.headers.get('user-agent'));
    const preferredMobileMode = userId
        ? req.cookies.get(`sl_mode_${userId}`)?.value || null
        : null;

    const permOpts = { roles, permissions, canAccessWeb, canAccessMobile };

    // Public print routes
    if (pathname.startsWith('/print/')) {
        return NextResponse.next();
    }

    // Login route
    if (pathname === '/login') {
        const hasErrorParam = Boolean(searchParams.get('error'));
        if (isLoggedIn && !hasErrorParam) {
            if (!superAdmin) {
                if (!canAccessWeb && !canAccessMobile) return NextResponse.next();
                if (isMobileDevice && !canAccessMobile) return NextResponse.next();
                if (!isMobileDevice && !canAccessWeb) return NextResponse.next();
            }
            const target = getFirstAllowedPath(permOpts, isMobileDevice, preferredMobileMode);
            if (target) {
                return NextResponse.redirect(new URL(target, req.url));
            }
        }
        return NextResponse.next();
    }

    // Require authentication for all other routes
    if (!isLoggedIn) {
        return NextResponse.redirect(new URL('/login', req.url));
    }

    // Platform (Device + Panel) access check — Super Admin is never locked out
    if (!superAdmin) {
        if (!canAccessWeb && !canAccessMobile) {
            return NextResponse.redirect(new URL('/login?error=NO_ACCESS', req.url));
        }
        if (isMobileDevice && !canAccessMobile) {
            return NextResponse.redirect(new URL('/login?error=NO_MOBILE_ACCESS', req.url));
        }
        if (!isMobileDevice && !canAccessWeb) {
            return NextResponse.redirect(new URL('/login?error=NO_WEB_ACCESS', req.url));
        }
    }

    // Module-level route check
    const moduleKey = getModuleKeyForPathname(pathname);
    if (moduleKey) {
        // Specific edit-only subroutes require "edit" level
        const requiresEdit =
            pathname === '/tickets/new' ||
            (pathname.startsWith('/tickets/') && pathname.endsWith('/edit'));

        const allowed = requiresEdit
            ? canEditModule(moduleKey, permOpts)
            : canViewModule(moduleKey, permOpts);

        if (!allowed) {
            if (requiresEdit && canViewModule(moduleKey, permOpts)) {
                return NextResponse.redirect(new URL('/tickets', req.url));
            }
            const fallback = getFirstAllowedPath(permOpts, isMobileDevice, preferredMobileMode);
            if (fallback && fallback !== pathname) {
                return NextResponse.redirect(new URL(fallback, req.url));
            }
            return NextResponse.redirect(new URL('/login?error=NO_ACCESS', req.url));
        }
    }

    const res = NextResponse.next();

    // Persist last visited Saha / Atölye mode per user (skip background prefetches)
    const isPrefetch =
        req.headers.get('next-router-prefetch') === '1' ||
        req.headers.get('purpose') === 'prefetch';
    if (!isPrefetch && userId) {
        if (pathname === '/service' || pathname.startsWith('/service/')) {
            res.cookies.set(`sl_mode_${userId}`, 'service', {
                path: '/',
                maxAge: 60 * 60 * 24 * 365,
                sameSite: 'lax',
            });
        } else if (pathname === '/technician' || pathname.startsWith('/technician/')) {
            res.cookies.set(`sl_mode_${userId}`, 'technician', {
                path: '/',
                maxAge: 60 * 60 * 24 * 365,
                sameSite: 'lax',
            });
        }
    }

    return res;
});

export const config = {
    matcher: ['/((?!api|_next/static|_next/image|favicon.ico|icons|fonts|manifest.json|sw.js|workbox-.*|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js)$).*)'],
};
