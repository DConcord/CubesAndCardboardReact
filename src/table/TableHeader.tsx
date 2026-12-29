import Dropdown from "react-bootstrap/Dropdown";
import { NavLink } from "react-router";
import { mdiMenu, mdiThemeLightDark } from "@mdi/js";
import { usePasswordless } from "amazon-cognito-passwordless-auth/react";
import Icon from "../components/Icon";
import { resetTheme, setTheme, THEME } from "../components/Theme";
import { Meeple } from "./pieces";
import useViewer from "./useViewer";

const adminPages = [
  ["/", "Events"],
  ["/players", "Players"],
  ["/logs", "Logs"],
  ["/tutorials", "Tutorials"],
  ["/tbd", "TBD Gallery"],
];

interface TableHeaderProps {
  signIn: () => void;
  signOut: () => void;
  openProfile: () => void;
  manageCredentials: () => void;
}
export default function TableHeader({ signIn, signOut, openProfile, manageCredentials }: TableHeaderProps) {
  const { signInStatus, signingInStatus, tokensParsed, showAuthenticatorManager } = usePasswordless();
  const { signedIn, isAdmin } = useViewer();
  const status =
    signingInStatus === "SIGNING_IN_WITH_LINK"
      ? "Checking the sign-in link..."
      : signingInStatus === "SIGNING_OUT"
        ? "Signing out..."
        : signingInStatus === "SIGNIN_LINK_EXPIRED" && !signedIn
          ? "That sign-in link has expired. Sign in again to get a new one."
          : "";
  const themes = (
    <>
      <Dropdown.Header>Theme</Dropdown.Header>
      <Dropdown.Item as="button" onClick={() => setTheme(THEME.LIGHT)}>
        Light
      </Dropdown.Item>
      <Dropdown.Item as="button" onClick={() => setTheme(THEME.DARK)}>
        Dark
      </Dropdown.Item>
      <Dropdown.Item as="button" onClick={() => resetTheme()}>
        Auto
      </Dropdown.Item>
    </>
  );

  return (
    <header className="table-header">
      <div className="table-header-inner">
        <a className="brand" href="https://cubesandcardboard.net/">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 2.5l8.5 4.7v9.6L12 21.5l-8.5-4.7V7.2zM3.5 7.2L12 12l8.5-4.8M12 12v9.5" />
          </svg>
          Cubes &amp; Cardboard
        </a>
        {import.meta.env.VITE_ENV_TITLE && <span className="env-tag">{import.meta.env.VITE_ENV_TITLE}</span>}
        <div className="header-actions">
          {isAdmin && (
            <nav aria-label="Pages" className="admin-pages">
              {adminPages.slice(0, 4).map(([to, name]) => (
                <NavLink key={to} to={to} end>
                  {name}
                </NavLink>
              ))}
            </nav>
          )}
          {signedIn ? (
            <Dropdown align="end">
              <Dropdown.Toggle bsPrefix="header-button" aria-label="Menu">
                <span className="user-name">
                  <Meeple className="is-brand" />
                  {String(tokensParsed!.idToken.given_name)}
                </span>
                <span className="user-burger">
                  <Icon path={mdiMenu} size={1} />
                </span>
              </Dropdown.Toggle>
              <Dropdown.Menu>
                {isAdmin && (
                  <div className="menu-pages">
                    {adminPages.map(([to, name]) => (
                      <Dropdown.Item key={to} as={NavLink} to={to} end>
                        {name}
                      </Dropdown.Item>
                    ))}
                    <Dropdown.Divider />
                  </div>
                )}
                <Dropdown.Item as="button" onClick={openProfile}>
                  Profile
                </Dropdown.Item>
                <Dropdown.Item as="button" onClick={manageCredentials} disabled={showAuthenticatorManager}>
                  Manage credentials
                </Dropdown.Item>
                <Dropdown.Divider />
                {themes}
                <Dropdown.Divider />
                <Dropdown.Item as="button" onClick={signOut}>
                  Sign out
                </Dropdown.Item>
              </Dropdown.Menu>
            </Dropdown>
          ) : (
            <>
              <Dropdown align="end">
                <Dropdown.Toggle bsPrefix="header-button" aria-label="Theme">
                  <Icon path={mdiThemeLightDark} size={1} />
                </Dropdown.Toggle>
                <Dropdown.Menu>{themes}</Dropdown.Menu>
              </Dropdown>
              {signInStatus === "NOT_SIGNED_IN" && (
                <button type="button" className="btn btn-primary" onClick={signIn}>
                  Sign in
                </button>
              )}
            </>
          )}
        </div>
      </div>
      {status && (
        <div className="header-status" role="status">
          {status}
        </div>
      )}
    </header>
  );
}
