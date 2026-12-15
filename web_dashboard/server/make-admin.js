// Grants or revokes the admin role: node make-admin.js <email> [--revoke]
// The first admin is made here; after that, admins manage the role in the web console.
import 'dotenv/config'
import './src/firebase-admin.js'
import { getAuth } from 'firebase-admin/auth'
import { setAdmin } from './src/services/adminRole.js'

const [email, flag] = process.argv.slice(2)
if (!email || email.startsWith('--') || (flag && flag !== '--revoke')) {
  console.error('Usage: node make-admin.js <email> [--revoke]')
  process.exit(1)
}

try {
  const { uid } = await getAuth().getUserByEmail(email)
  const admin = flag !== '--revoke'
  await setAdmin(uid, admin)
  console.log(admin
    ? `${email} is now an admin. They must sign out and back in to get the Admin section.`
    : `${email} is no longer an admin, and has been signed out everywhere.`)
  process.exit(0)
} catch (err) {
  console.error(`ERROR: ${err.message}`)
  process.exit(1)
}
