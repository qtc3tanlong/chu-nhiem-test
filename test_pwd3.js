import bcrypt from 'bcryptjs';
console.log(bcrypt.compareSync('admin123', '$2b$10$d6fKRdMCZgc7hgXXVo.Su.q3BLYmZs9tIK.4bn242Xey174UlTleO'));
