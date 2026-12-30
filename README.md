# Admin portal website

React 19, Vite, CSS modules; port 5180. Overview, logs (live and older), database tables (to look at only) and visits, for `admin-portal-backend`.

- `npm run dev`, `npm test`, `npm run lint`, `npm run build`
- To try it without the real servers, see the backend's README.
- `src/api.ts` renews the sign-in after a 401 and shows the right screen when the portal is locked.
- Requests a page makes by itself carry `X-Background`, so that an open tab does not keep the portal unlocked.
