import {
  Suspense,
  useMemo,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';
import { useLocation, useNavigate } from 'react-router';

import { ChunkBoundary } from '#components/chunk-boundary';
import { lazyChunk } from '#lib/chunk-reload';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import {
  RecordDrawerContext,
  type RecordDrawerApi,
} from '@/lib/itam/record-drawer';

// Application change (ITAM, 2026-12-18): what the drawer shows — the
// record's page in a router of its own — loads the first time a record
// opens in it, not with every page.
const RecordDrawerBody = lazyChunk(() => import('./record-drawer-body.js'));

/**
 * The drawer related records open in; the application shell mounts it
 * once for every page. It shows the record's own detail page — the same
 * header, information card and tabs as the full view — in a panel a little
 * smaller than the page. Records stack: a reference inside the drawer opens
 * on top, and 返回 goes back one. Leaving the record — the full-page button,
 * a breadcrumb, a deleted record — closes it and moves the page there.
 */
export function RecordDrawerProvider({
  children,
}: {
  readonly children: ReactNode;
}): ReactElement {
  const [stack, setStack] = useState<readonly string[]>([]);
  const location = useLocation();
  const navigate = useNavigate();
  // Reset while rendering rather than in an effect, so the closed drawer
  // never paints once with the previous page's record.
  const [pathname, setPathname] = useState(location.pathname);
  if (pathname !== location.pathname) {
    setPathname(location.pathname);
    setStack([]);
  }
  const api = useMemo<RecordDrawerApi>(
    () => ({
      open: (to) =>
        setStack((current) =>
          current.at(-1) === to ? current : [...current, to],
        ),
    }),
    [],
  );
  const current = stack.at(-1);
  return (
    <RecordDrawerContext.Provider value={api}>
      {children}
      <Sheet
        open={current !== undefined}
        onOpenChange={(open) => {
          if (!open) setStack([]);
        }}
      >
        <SheetContent
          // A little smaller than the page: the sheet's own right-side
          // width classes carry a data-side variant, so these do too to
          // replace rather than lose to them.
          // `itam-record-drawer`: it moves left of the assistant's panel (styles.css).
          className='itam-record-drawer gap-0 overflow-y-auto bg-background data-[side=right]:w-[min(680px,88vw)] data-[side=right]:sm:max-w-none'
        >
          {current ? (
            <ChunkBoundary>
              <Suspense fallback={<DrawerLoading />}>
                <RecordDrawerBody
                  key={current}
                  to={current}
                  canGoBack={stack.length > 1}
                  onBack={() => setStack((entries) => entries.slice(0, -1))}
                  onLeave={(path) => {
                    setStack([]);
                    void navigate(path);
                  }}
                />
              </Suspense>
            </ChunkBoundary>
          ) : null}
        </SheetContent>
      </Sheet>
    </RecordDrawerContext.Provider>
  );
}

function DrawerLoading(): ReactElement {
  return (
    <div className='flex flex-col gap-3 p-4'>
      <Skeleton className='h-6 w-1/3' />
      <Skeleton className='h-32 w-full' />
    </div>
  );
}
