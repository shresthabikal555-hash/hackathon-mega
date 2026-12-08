import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { LogOut } from "lucide-react";

import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { isAdminQuery } from "@/lib/schedule";

const navClass =
  "rounded-full px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground data-[status=active]:bg-glass-strong data-[status=active]:text-foreground";

export function AppHeader({ userId, email }: { userId: string; email: string }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: isAdmin } = useQuery(isAdminQuery(userId));

  async function handleSignOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/auth", replace: true });
  }

  return (
    <header className="glass sticky top-3 z-40 mx-3 mt-3 rounded-2xl px-4 py-3 sm:mx-6">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 sm:flex">
        <Link to="/dashboard" className="min-w-0">
          <Logo />
        </Link>
        <nav className="col-span-2 row-start-2 flex gap-1 sm:ml-6 sm:flex-1" aria-label="Main">
          <Link to="/dashboard" className={navClass}>
            My schedule
          </Link>
          {isAdmin ? (
            <Link to="/admin" className={navClass}>
              Admin
            </Link>
          ) : null}
        </nav>
        <div className="flex shrink-0 items-center gap-3">
          <span className="hidden max-w-48 truncate text-sm text-muted-foreground md:inline">
            {email}
          </span>
          <Button variant="outline" size="sm" onClick={handleSignOut}>
            <LogOut />
            Sign out
          </Button>
        </div>
      </div>
    </header>
  );
}
