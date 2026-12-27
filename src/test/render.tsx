import { ReactElement, Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { playersGroups } from "./fixtures";

export function renderWithProviders(ui: ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } },
  });
  // The page loads players before a form or card can open
  queryClient.setQueryData(["players"], playersGroups);
  const view = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        {/* App.tsx wraps every page the same way; lazy-loaded parts rely on it */}
        <Suspense fallback={<>...</>}>{ui}</Suspense>
      </MemoryRouter>
    </QueryClientProvider>
  );
  return { user: userEvent.setup(), queryClient, ...view };
}
