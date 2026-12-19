import { Skeleton } from '@/components/ui/skeleton'

/** Placeholder while a route reads its URL params. */
export function PageSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-7 w-56" />
      <Skeleton className="h-4 w-80" />
      <Skeleton className="h-72 w-full rounded-2xl" />
    </div>
  )
}
