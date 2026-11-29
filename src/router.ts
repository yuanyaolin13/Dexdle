// Two routes, no router library: "/" (the daily) and "/unlimited". Uses the History API, so links are
// real URLs, the back/forward buttons work, and /unlimited can be bookmarked. The static host must serve
// index.html for unknown paths (see public/_redirects); Vite's dev and preview servers already do.

import { useEffect, useState } from 'react';

export type Route = 'daily' | 'unlimited';

/** The app's base path without a trailing slash ('' when served from the domain root). */
const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');

export const hrefFor = (route: Route) => `${BASE}${route === 'unlimited' ? '/unlimited' : '/'}`;

function currentRoute(): Route {
  const path = window.location.pathname.slice(BASE.length).replace(/\/+$/, '');
  return path === '/unlimited' ? 'unlimited' : 'daily';
}

export function navigate(route: Route, { replace = false } = {}) {
  const href = hrefFor(route);
  if (window.location.pathname !== href) {
    window.history[replace ? 'replaceState' : 'pushState'](null, '', href);
  }
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo({ top: 0 });
}

/** The current route, updated on navigate() and on the browser's back/forward buttons. */
export function useRoute(): Route {
  const [route, setRoute] = useState(currentRoute);
  useEffect(() => {
    const onChange = () => setRoute(currentRoute());
    window.addEventListener('popstate', onChange);
    return () => window.removeEventListener('popstate', onChange);
  }, []);
  return route;
}
