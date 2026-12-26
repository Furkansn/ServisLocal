import NextAuth, { CredentialsSignin } from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import bcrypt from 'bcryptjs';
import prisma from './prisma';
import { isMobileUserAgent, isSuperAdminRole, normalizePermissionsMap } from './permissions';

class InactiveAccountError extends CredentialsSignin {
    code = 'INACTIVE_ACCOUNT';
}
class NoWebAccessError extends CredentialsSignin {
    code = 'NO_WEB_ACCESS';
}
class NoMobileAccessError extends CredentialsSignin {
    code = 'NO_MOBILE_ACCESS';
}
class NoAccessError extends CredentialsSignin {
    code = 'NO_ACCESS';
}

export const { handlers, signIn, signOut, auth } = NextAuth({
    secret: process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET || 'servislocal-secret-prod-2026',
    trustHost: true,
    providers: [
        Credentials({
            name: 'Credentials',
            credentials: {
                email: { label: 'Email', type: 'email' },
                password: { label: 'Şifre', type: 'password' },
            },
            async authorize(credentials, request) {
                if (!credentials?.email || !credentials?.password) return null;

                const emailInput = (credentials.email as string).trim();
                const personnel = await prisma.personnel.findFirst({
                    where: {
                        email: {
                            equals: emailInput,
                            mode: 'insensitive',
                        },
                    },
                    include: {
                        roles: true,
                    },
                });

                if (!personnel) return null;

                const isValid = await bcrypt.compare(
                    credentials.password as string,
                    personnel.passwordHash
                );

                if (!isValid) return null;

                if (!personnel.isActive) {
                    throw new InactiveAccountError();
                }

                const roles = personnel.roles.map((r) => r.role);
                const superAdmin = isSuperAdminRole(roles);
                const canAccessWeb = superAdmin ? true : personnel.canAccessWeb !== false;
                const canAccessMobile = superAdmin ? true : personnel.canAccessMobile !== false;

                if (!superAdmin) {
                    if (!canAccessWeb && !canAccessMobile) {
                        throw new NoAccessError();
                    }
                    const userAgent = request?.headers?.get('user-agent') || '';
                    const isMobile = isMobileUserAgent(userAgent);
                    if (isMobile && !canAccessMobile) {
                        throw new NoMobileAccessError();
                    }
                    if (!isMobile && !canAccessWeb) {
                        throw new NoWebAccessError();
                    }
                }

                const permissions = personnel.permissions
                    ? normalizePermissionsMap(personnel.permissions as Record<string, unknown>)
                    : null;

                return {
                    id: personnel.id,
                    name: personnel.name,
                    email: personnel.email,
                    roles,
                    canAccessWeb,
                    canAccessMobile,
                    permissions,
                };
            },
        }),
    ],
    pages: {
        signIn: '/login',
    },
    callbacks: {
        async jwt({ token, user }) {
            if (user) {
                token.id = user.id;
                token.roles = (user as any).roles || [];
                token.canAccessWeb = (user as any).canAccessWeb !== false;
                token.canAccessMobile = (user as any).canAccessMobile !== false;
                token.permissions = (user as any).permissions || null;
                token.permSyncAt = Date.now();
            } else if (token.id) {
                const lastSync = typeof token.permSyncAt === 'number' ? token.permSyncAt : 0;
                if (Date.now() - lastSync > 3000) {
                    try {
                        const dbUser = await prisma.personnel.findUnique({
                            where: { id: token.id as string },
                            select: {
                                isActive: true,
                                canAccessWeb: true,
                                canAccessMobile: true,
                                permissions: true,
                                roles: { select: { role: true } },
                            },
                        });
                        if (!dbUser || !dbUser.isActive) {
                            return null;
                        }
                        const roles = dbUser.roles.map((r) => r.role);
                        const superAdmin = isSuperAdminRole(roles);
                        token.roles = roles;
                        token.canAccessWeb = superAdmin ? true : dbUser.canAccessWeb !== false;
                        token.canAccessMobile = superAdmin ? true : dbUser.canAccessMobile !== false;
                        token.permissions = dbUser.permissions
                            ? normalizePermissionsMap(dbUser.permissions as Record<string, unknown>)
                            : null;
                        token.permSyncAt = Date.now();
                    } catch (err) {
                        console.warn('[auth.jwt] Live permission sync skipped:', err);
                    }
                }
            }
            return token;
        },
        async session({ session, token }) {
            if (session.user && token) {
                session.user.id = token.id as string;
                (session.user as any).roles = token.roles || [];
                (session.user as any).canAccessWeb = token.canAccessWeb !== false;
                (session.user as any).canAccessMobile = token.canAccessMobile !== false;
                (session.user as any).permissions = token.permissions || null;
            }
            return session;
        },
    },
    session: {
        strategy: 'jwt',
    },
});
