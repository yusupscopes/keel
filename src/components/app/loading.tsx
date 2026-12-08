import { PageSkeleton } from "./page-skeleton";

/**
 * Shared `loading.tsx` for dashboard pages. Each page that reads the session
 * re-exports this, so client navigations between sibling pages stay instant
 * (Cache Components needs a Suspense boundary in the destination segment).
 */
export default function Loading() {
  return <PageSkeleton />;
}
