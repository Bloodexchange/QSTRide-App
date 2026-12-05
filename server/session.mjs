export function requireAccount(auth) {
  return async (req, res, next) => {
    const session = await auth.api.getSession({ headers: new Headers(req.headers) });
    if (!session) return res.status(401).json({ error: "Sign in again to continue." });
    if (req.get("x-qstride-user") !== session.user.id)
      return res.status(409).json({ error: "Account changed. Open Profile to reconnect." });
    res.locals.account = session.user;
    next();
  };
}
