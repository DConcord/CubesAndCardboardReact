import { useEffect, useRef, useState } from "react";
import { usePasswordless } from "amazon-cognito-passwordless-auth/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchEventsApi, fetchEventsApiOptions, fetchEventsOptions } from "./Queries";
import { authenticated } from "../utilities/Authenticated";

/** The upcoming events, kept fresh around event start times and the Sunday RSVP change. Used by both looks. */
export function useUpcomingEvents() {
  const { signInStatus, tokensParsed, tokens } = usePasswordless();
  const eventsQuery =
    tokens && signInStatus == "SIGNED_IN" ? useQuery(fetchEventsApiOptions()) : useQuery(fetchEventsOptions());
  const queryClient = useQueryClient();

  const earlyRefreshRef = useRef(Infinity);
  useEffect(() => {
    const now = Date.now();
    const tenMinutesInMs = 10 * 60 * 1000;
    const nextSundayMidnight = new Date(
      new Date().setDate(new Date().getDate() + ((7 - new Date().getDay()) % 7)),
    ).setHours(0, 0, 0, 0);
    const msUntilNextSundayMidnight = nextSundayMidnight - now;
    const nextSundayMidnightWithinTenMin = msUntilNextSundayMidnight <= tenMinutesInMs;

    const eventEarlyRefresh = eventsQuery.data
      ? eventsQuery.data
          .filter((event) => {
            const timeDiff = Date.parse(event.date) - Date.now();
            return timeDiff <= tenMinutesInMs && timeDiff >= 0;
          })
          .map((event) => Date.parse(event.date)) // - Date.now())
      : [];
    earlyRefreshRef.current = Math.min(
      nextSundayMidnightWithinTenMin ? nextSundayMidnight : Infinity,
      ...(eventEarlyRefresh ?? Infinity),
    );
    if (earlyRefreshRef.current == Infinity) return;

    const refetchEarly = setInterval(() => {
      const earlyRefresh = earlyRefreshRef.current;
      if (earlyRefresh < Date.now()) {
        queryClient.invalidateQueries({ queryKey: ["events"] });
      }
      if (earlyRefresh + 70000 < Date.now()) {
        earlyRefreshRef.current = Infinity;
        clearInterval(refetchEarly);
        return;
      }
    }, 5000);

    return () => clearInterval(refetchEarly);
  }, [eventsQuery.data]);

  const eventsApiRefreshMutation = useMutation({
    mutationFn: () => fetchEventsApi({}),
    onSuccess: (data) => {
      queryClient.setQueryData(["events"], data);
    },
  });

  useEffect(() => {
    if (authenticated({ signInStatus, tokensParsed })) {
      eventsApiRefreshMutation.mutate();
    }
  }, [tokens]);

  return eventsQuery;
}

/** Whether an admin wants to see the admin controls. Remembered in this browser. */
export function useShowAdmin() {
  const { signInStatus, tokensParsed, tokens } = usePasswordless();
  const [showAdmin, setShowAdmin] = useState<boolean>(() => {
    // getting stored value
    const saved = localStorage.getItem("showAdmin");
    if (saved === null) return true;
    return JSON.parse(saved);
  });

  useEffect(() => {
    localStorage.setItem("showAdmin", JSON.stringify(showAdmin));
  }, [showAdmin]);

  useEffect(() => {
    if (!authenticated({ signInStatus, tokensParsed, group: ["admin"] })) setShowAdmin(true);
  }, [tokens]);

  return [showAdmin, setShowAdmin] as const;
}
