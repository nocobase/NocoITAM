import { useLocation, type To } from 'react-router';

/**
 * The search parameters that open ITAM's dialogs over the Users list (client/pages/settings/users.tsx, which
 * replaces the Users plugin's list page): Invite (`?invite`) and Reset password (`?password=<user id>`). They were
 * child routes of ITAM's own Users route until template 2.0, when User management became the plugin's, whose route
 * takes no children of the application's (as NocoCRM, 2.0.0-beta.7).
 */
export const INVITE_PARAM = 'invite';
export const PASSWORD_PARAM = 'password';

/** The list's address with `name` set to `value`, or without it when `value` is null. */
export function useListLink(): (name: string, value: string | null) => To {
  const location = useLocation();
  return (name, value) => {
    const params = new URLSearchParams(location.search);
    if (value === null) params.delete(name);
    else params.set(name, value);
    const search = params.toString();
    return { pathname: location.pathname, search: search ? `?${search}` : '' };
  };
}
