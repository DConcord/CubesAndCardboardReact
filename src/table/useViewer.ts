import { usePasswordless } from "amazon-cognito-passwordless-auth/react";
import { authenticated } from "../utilities/Authenticated";
import { Viewer } from "../utilities/eventRules";

export default function useViewer(): Viewer & { isPlayer: boolean } {
  const { signInStatus, tokensParsed } = usePasswordless();
  const inGroup = (group: string) => authenticated({ signInStatus, tokensParsed, group: [group] });
  const signedIn = authenticated({ signInStatus, tokensParsed });
  return {
    signedIn,
    userId: signedIn ? tokensParsed!.idToken.sub : "",
    isAdmin: inGroup("admin"),
    isPlayer: inGroup("player"),
  };
}
