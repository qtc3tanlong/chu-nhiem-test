import bcrypt from 'bcryptjs';
console.log(bcrypt.compareSync('admin', '$2b$10$d6fKRdMCZgc7hgXXVo.Su.q3BLYmZs9tIK.4bn242Xey174UlTleO'));
console.log(bcrypt.compareSync('conhungcute', '$2b$10$d6fKRdMCZgc7hgXXVo.Su.q3BLYmZs9tIK.4bn242Xey174UlTleO'));
