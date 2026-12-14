import bcrypt from 'bcryptjs';

const password = process.argv[2];
if (!password) {
  console.error('Foydalanish: node scripts/hash-password.mjs "<yangi_parol>"');
  process.exit(1);
}

const COST = 12;
const hash = bcrypt.hashSync(password, COST);
console.log(hash);
