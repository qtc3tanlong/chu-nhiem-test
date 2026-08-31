import bcrypt from 'bcryptjs';
const hash = '$2b$10$SB/t0QTmJeWFwinCA7r7/OFJtR4NRSnh7iTmjN1GhzZ.rMd7vChTS';
const testPasswords = ['admin123', '123456', 'conhungcute', 'password', 'gvcn', 'Sao Mai', 'Cô giáo Dương Thị Sao Mai'];

testPasswords.forEach(pw => {
  console.log(`Testing '${pw}':`, bcrypt.compareSync(pw, hash));
});
