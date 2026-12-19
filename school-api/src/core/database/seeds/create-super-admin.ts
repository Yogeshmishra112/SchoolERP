/**
 * Creates the platform super admin on a fresh production database (the demo seed refuses to run there):
 *
 *   SUPER_ADMIN_PASSWORD='<temporary password>' npm run create-super-admin -- --email you@example.in --name "Your Name" [--mobile 98xxxxxxxx]
 *
 * The password is read from the environment, not the command line, so it stays out of shell history and process lists.
 * The account must change it at first sign-in. Refuses if that email or mobile is already used.
 * With --if-missing (used by deploy/setup.sh) it does nothing, successfully, when any super admin already exists.
 */
import 'reflect-metadata';
import { z } from 'zod';
import { email as emailRule, mobile as mobileRule, name as nameRule, password as passwordRule } from '../../../common/http/schemas.js';
import { hashPassword } from '../../../common/utils/crypto.js';
import { newId } from '../../../common/utils/id.js';
import { User } from '../../../modules/auth/entities/user.entity.js';
import dataSource from '../data-source.js';

const arg = (flag: string) => {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : undefined;
};

const input = z
  .object({ email: emailRule, name: nameRule, mobile: mobileRule.optional(), password: passwordRule })
  .safeParse({ email: arg('--email'), name: arg('--name'), mobile: arg('--mobile'), password: process.env.SUPER_ADMIN_PASSWORD });
if (!input.success) {
  console.error('Usage: SUPER_ADMIN_PASSWORD=<temporary password> npm run create-super-admin -- --email <email> --name "<name>" [--mobile <10 digits>]');
  for (const i of input.error.issues) console.error(`  - ${i.path.join('.') || 'input'}: ${i.message}`);
  process.exit(2);
}
const { email, name, mobile, password } = input.data;

await dataSource.initialize();
try {
  const users = dataSource.getRepository(User);
  if (process.argv.includes('--if-missing') && (await users.existsBy({ isSuperAdmin: true }))) {
    console.log('A super admin already exists: nothing to do.');
    process.exit(0);
  }
  if (await users.existsBy({ email })) throw new Error(`A user with ${email} already exists`);
  if (mobile && (await users.existsBy({ mobile }))) throw new Error(`A user with mobile ${mobile} already exists`);
  await users.insert({
    id: newId(),
    name,
    email,
    mobile: mobile ?? null,
    passwordHash: await hashPassword(password),
    isSuperAdmin: true,
    active: true,
    mustChangePassword: true,
    failedLogins: 0,
    lockedUntil: null,
    lastLoginAt: null,
  });
  console.log(`Super admin ${email} created. Sign in and choose a new password; then add schools from Super Admin › Schools.`);
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await dataSource.destroy();
}
