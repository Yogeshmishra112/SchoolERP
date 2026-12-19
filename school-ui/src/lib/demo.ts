/**
 * Demo logins on the sign-in page and the "demo data" footer, set at build time by NEXT_PUBLIC_DEMO_LOGINS:
 *   (unset) or true  every demo login, the super admin included (a laptop while testing)
 *   schools          the demo school logins only, never the super admin (a public demo server: deploy/setup.sh --demo)
 *   false            none (a server for a real school)
 */
const MODE = process.env.NEXT_PUBLIC_DEMO_LOGINS

export const IS_DEMO = MODE !== 'false'

/** The super admin's demo button: only where its password is the public demo one (never on a server). */
export const SHOW_SUPER_ADMIN_DEMO = IS_DEMO && MODE !== 'schools'
