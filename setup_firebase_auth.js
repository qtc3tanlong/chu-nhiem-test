import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import fs from 'fs';

const config = JSON.parse(fs.readFileSync('./firebase-applet-config.json', 'utf8'));
initializeApp({ projectId: config.projectId });
const db = getFirestore(config.firestoreDatabaseId);
const auth = getAuth();

async function migrate() {
  const data = JSON.parse(fs.readFileSync('./data/class_database.json', 'utf8'));
  const users = data.users || [];
  
  for (const user of users) {
    const email = `${user.username}@class.local`.toLowerCase();
    let firebaseUid;
    try {
      // Check if user already exists
      const existingUser = await auth.getUserByEmail(email);
      firebaseUid = existingUser.uid;
      console.log(`User ${email} already exists.`);
    } catch (error) {
      if (error.code === 'auth/user-not-found') {
        // Create user
        const newUser = await auth.createUser({
          email: email,
          password: user.username === 'gvcn' ? 'admin123' : '123456', // Default passwords for migration
          displayName: user.fullName
        });
        firebaseUid = newUser.uid;
        console.log(`Created user ${email} with uid ${firebaseUid}`);
      } else {
        console.error('Error fetching user:', error);
        continue;
      }
    }
    
    // Set custom claims (optional, but good for token checks)
    await auth.setCustomUserClaims(firebaseUid, { role: user.role });
    
    // Store in users collection
    await db.collection('users').doc(firebaseUid).set({
      id: firebaseUid,
      legacyId: user.id,
      username: user.username,
      role: user.role,
      fullName: user.fullName,
      studentId: user.studentId || null,
      group: user.group || null,
      position: user.position || null,
      isActive: user.isActive !== false
    });
    console.log(`Updated Firestore document for ${email}`);
  }
}

migrate().then(() => console.log('Migration complete.')).catch(console.error);
