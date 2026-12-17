/** Everyone who signs in at /admin/login. What each may do is decided by the server. */
export const isStaffRole = (role) => ["admin", "superadmin", "supervisor", "employee"].includes(role);

/** The pages field and office staff have; admins are checked by their permissions. */
export const staffMayOpen = (user, path) => {
  if (user?.role === "employee") return path === "/admin";
  if (user?.role === "supervisor") {
    return path === "/admin" || path.startsWith("/admin/employees")
      || (path.startsWith("/admin/sewaks") && user.allowedCreationScope === "all");
  }
  return true;
};
