export const OSE_ADMIN_PATHS = new Set([
  "/admin",
  "/admin/requests",
  "/admin/assignments",
  "/admin/users",
]);

export function isOseAdminPath(pathname: string) {
  return OSE_ADMIN_PATHS.has(pathname.split(/[?#]/, 1)[0]);
}
