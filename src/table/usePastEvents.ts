import { useQuery } from "@tanstack/react-query";
import { fetchEventsApi } from "../components/Queries";
import { canSeeEvent } from "../utilities/eventRules";
import { hasStarted } from "./dates";
import useViewer from "./useViewer";

/** Finished events this person may see, newest first. The API only answers signed-in people. */
export default function usePastEvents() {
  const viewer = useViewer();
  const query = useQuery({
    queryKey: ["events", "all", "today"],
    queryFn: () => fetchEventsApi({ dateGte: "all", dateLte: "today" }),
    staleTime: 1000 * 60 * 60 * 6,
    refetchInterval: 1000 * 60 * 60 * 6,
    enabled: viewer.signedIn,
  });
  const events = (viewer.signedIn ? query.data ?? [] : [])
    .filter((event) => hasStarted(event.date) && canSeeEvent(event, viewer))
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  return { events, isLoading: query.isLoading, isError: query.isError };
}
