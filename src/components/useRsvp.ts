import { useState } from "react";
import { AxiosError } from "axios";
import { usePasswordless } from "amazon-cognito-passwordless-auth/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient, fetchEventsApiOptions } from "./Queries";
import { GameKnightEvent } from "../types/Events";

/** Saves the signed-in player's answer. Repeating the current answer clears it. Used by both looks. */
export default function useRsvp(event: GameKnightEvent) {
  const { signInStatus, tokensParsed } = usePasswordless();

  const queryClient = useQueryClient();

  let player_id = "";
  if (signInStatus === "SIGNED_IN" && tokensParsed) {
    player_id = String(tokensParsed.idToken.sub);
  }

  const [yesWaiting, setYesWaiting] = useState(false);
  const [noWaiting, setNoWaiting] = useState(false);
  const handleYes = () => {
    setYesWaiting(true);
    if (event.attending.includes(player_id)) {
      const body = {
        event_id: event.event_id,
        user_id: player_id,
        rsvp: "attending",
      };
      eventRsvpMutation.mutate({ params: body, method: "DELETE" });
    } else {
      const body = {
        event_id: event.event_id,
        user_id: player_id,
        rsvp: "attending",
      };
      eventRsvpMutation.mutate({ body: body, method: "POST" });
    }
  };
  const handleNo = () => {
    setNoWaiting(true);
    if (event.not_attending.includes(player_id)) {
      const body = {
        event_id: event.event_id,
        user_id: player_id,
        rsvp: "not_attending",
      };
      eventRsvpMutation.mutate({ params: body, method: "DELETE" });
    } else {
      const body = {
        event_id: event.event_id,
        user_id: player_id,
        rsvp: "not_attending",
      };
      eventRsvpMutation.mutate({ body: body, method: "POST" });
    }
  };

  const [rsvpError, setRsvpError] = useState("");
  interface eventRsvpProps {
    body?: Object | null;
    params?: Object | null;
    method: string;
  }
  const eventRsvpMutation = useMutation({
    mutationFn: async ({ body = null, params = null, method }: eventRsvpProps) => {
      await apiClient({
        params: params,
        method: method,
        url: "event/rsvp",
        data: body,
      });
    },
    onSuccess: async (data) => {
      console.log(data);
      await queryClient.refetchQueries(fetchEventsApiOptions());
      setYesWaiting(false);
      setNoWaiting(false);
    },
    onError: async (error: AxiosError) => {
      console.error(error);
      if (error.response) {
        setRsvpError(`${error.message}\n${JSON.stringify(error.response.data).replaceAll(/["{}]/g, "")}`);
      } else {
        setRsvpError(error.message);
      }

      setYesWaiting(false);
      setNoWaiting(false);
    },
  });

  return { player_id, yesWaiting, noWaiting, handleYes, handleNo, rsvpError, setRsvpError };
}
