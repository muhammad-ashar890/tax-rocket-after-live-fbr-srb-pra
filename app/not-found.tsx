import Link from "next/link";

import { Button } from "@/components/ui/button";

/**
 * Rendered by Next.js for any URL that matches no route, and for any
 * notFound() call inside a route. It sits inside the root layout, so the
 * site header stays available, the global font-sans stack applies, and a
 * lost visitor can always navigate away. Deliberately minimal: a giant
 * status number, one line of guidance, and the two destinations that
 * matter — sized for phones first (full-width buttons, fluid type).
 */
export default function NotFound() {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-4 py-16 text-center">
      <p className="text-8xl font-black tracking-tight text-primary sm:text-9xl">
        404
      </p>

      <h1 className="mt-5 max-w-lg text-2xl font-semibold tracking-tight sm:text-3xl">
        This page drifted off course
      </h1>

      <p className="mt-4 max-w-md text-balance text-muted-foreground">
        The page you are looking for does not exist, may have been moved, or
        the link you followed is out of date.
      </p>

      <div className="mt-9 flex w-full flex-col items-center gap-3 sm:w-auto sm:flex-row">
        <Button asChild size="lg" className="w-full sm:w-auto">
          <Link href="/tax/dashboard">Back to dashboard</Link>
        </Button>
        <Button asChild variant="outline" size="lg" className="w-full sm:w-auto">
          <Link href="/tax/new">Start a new filing</Link>
        </Button>
      </div>

      <p className="mt-7 text-sm text-muted-foreground">
        Need help?{" "}
        <Link
          href="/tax/guide"
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          Read the filing guide
        </Link>
      </p>
    </div>
  );
}
