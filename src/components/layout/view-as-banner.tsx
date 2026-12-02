import { ArrowLeft, Eye } from "lucide-react";

import { Button } from "@/components/ui/button";
import { exitViewAsAction } from "@/features/presale/actions";
import { getViewAs } from "@/server/auth/session";

/**
 * Shown on every page while a super admin views the app as a presale user.
 * Reads cookies, so it renders inside <Suspense> (see the admin layout).
 */
export async function ViewAsBanner() {
  const view = await getViewAs();
  if (!view) return null;
  return (
    <div className="sticky top-14 z-20 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-amber-300 bg-amber-100 px-4 py-2 text-amber-950 md:px-6 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100 print:hidden">
      <div className="flex min-w-0 items-center gap-2 text-sm">
        <Eye className="size-4 shrink-0" />
        <span className="min-w-0">
          ხედავთ როგორც პრისეილი: <strong>{view.user.name || view.user.email}</strong>
          <span className="opacity-75"> · მხოლოდ ნახვა</span>
        </span>
      </div>
      <form action={exitViewAsAction}>
        <Button type="submit" size="sm" className="bg-amber-600 font-semibold text-white shadow-sm hover:bg-amber-700">
          <ArrowLeft />
          მთავარზე დაბრუნება
        </Button>
      </form>
    </div>
  );
}
