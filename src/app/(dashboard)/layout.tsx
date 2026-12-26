import { SessionProvider } from 'next-auth/react';
import DashboardShell from '@/components/ui/DashboardShell';

export const dynamic = 'force-dynamic';

export default function DashboardLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <SessionProvider>
            <DashboardShell>{children}</DashboardShell>
        </SessionProvider>
    );
}
