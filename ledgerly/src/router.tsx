import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { ErrorNotice } from "@/components/error-notice";

export const getRouter = () => {
  const queryClient = new QueryClient();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
    defaultErrorComponent: ({ error }) => <div className="mx-auto max-w-md px-4 py-12"><ErrorNotice error={error} onRetry={() => window.location.reload()} /></div>,
  });

  return router;
};
