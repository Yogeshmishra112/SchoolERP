/**
 * Login-screen company copy, same as the MSM dashboard's ribhava-login.ts.
 * Kept local so SchoolERP does not import across repos.
 */

const WEBSITE = 'https://ribhavawebsite1.vercel.app'

export const RIBHAVA_LOGIN = {
  companyName: 'Ribhava Technologies',
  legalName: 'Ribhava Software Technologies Private Limited',
  line: 'Every great solution begins with understanding a need.',
  tagline: 'Technology with Purpose. Solutions with Impact.',
  copyrightYear: 2026,
  websiteUrl: WEBSITE,
  talkHref: `${WEBSITE}/contact`,
  aboutLinks: [
    { label: 'About us', href: WEBSITE },
    { label: 'Explore more', href: `${WEBSITE}/products` },
  ],
  product: {
    code: 'SchoolERP',
    name: 'School Management System',
  },
} as const
