// FIX: Imported Event and Cell types for new management functions.
import { Report, User, UserRole, PastorData, Cell, District } from '../types.ts';
import { firebaseConfig } from '../firebaseConfig.ts';

// Tell TypeScript that window has a firebase property of type 'any'.
// This is a common approach when a library is loaded via a script tag instead of an import.
declare global {
    interface Window {
        firebase: any;
    }
}

// --- FIREBASE INITIALIZATION ---
// This ensures Firebase is initialized only once.
if (!window.firebase.apps.length) {
  window.firebase.initializeApp(firebaseConfig);
}

const auth = window.firebase.auth();
const db = window.firebase.firestore();
// Pastor management (add, update, delete) still requires Cloud Functions because 
// the client SDK cannot create users or set custom role claims for security reasons.
const functions = window.firebase.app().functions();

// Disable persistence to get clearer permission errors instead of offline timeout errors.
// This must be done before any other Firestore operations.
try {
  db.settings({ persistence: false });
} catch (error: any) {
  if (error.code !== 'failed-precondition') {
      console.error("Error setting firestore persistence", error);
  }
  // This error can happen with hot-reloading, it's generally safe to ignore.
}

// Helper for calling Cloud Functions with improved error handling
// NOTE: This is now only used for pastor management functions which require Admin SDK privileges.
const callFunction = async (functionName: string, data: any = {}) => {
  try {
    const func = functions.httpsCallable(functionName);
    const result = await func(data);
    return result.data;
  } catch (error: any) {
    console.error(`Error calling function '${functionName}':`, error);
    if (error.code === 'internal') {
        throw new Error(`Erreur interne du serveur lors de l'appel à '${functionName}'. La fonction n'est peut-être pas déployée ou contient une erreur. Vérifiez les logs Firebase.`);
    }
    throw new Error(error.message || `Une erreur inconnue est survenue lors de l'appel à '${functionName}'.`);
  }
};


// --- API FUNCTIONS ---

export const api = {
  // --- AUTHENTICATION ---
  onAuthStateChanged: (callback: (user: User | null) => void) => {
    return auth.onAuthStateChanged(async (firebaseUser: any) => {
      if (firebaseUser) {
        const token = await firebaseUser.getIdTokenResult();
        const userDoc = await db.collection('users').doc(firebaseUser.uid).get();
        if(userDoc.exists){
            callback({
                uid: firebaseUser.uid,
                email: firebaseUser.email,
                name: userDoc.data()?.name || 'Utilisateur',
                role: token.claims.role as UserRole,
                ...userDoc.data(),
            });
        } else {
             callback(null); // User record not in Firestore
        }
      } else {
        callback(null);
      }
    });
  },
  login: async (email: string, pass: string): Promise<User> => {
    const { user: firebaseUser } = await auth.signInWithEmailAndPassword(email, pass);
    if (!firebaseUser) throw new Error("Utilisateur non trouvé.");
    
    const userDoc = await db.collection('users').doc(firebaseUser.uid).get();
    if (!userDoc.exists) throw new Error("Les informations de l'utilisateur n'existent pas dans la base de données.");
    
    const token = await firebaseUser.getIdTokenResult();
    
    return {
      uid: firebaseUser.uid,
      email: firebaseUser.email,
      name: userDoc.data()?.name,
      role: token.claims.role as UserRole,
      ...userDoc.data()
    };
  },
  logout: () => auth.signOut(),
  resetPassword: (email: string) => auth.sendPasswordResetEmail(email),

  // --- REPORT MANAGEMENT (Direct Firestore Access) ---
  submitReport: async (report: Omit<Report, 'id' | 'submittedAt'>) => {
    const reportWithTimestamp = {
      ...report,
      submittedAt: new Date().toISOString(),
    };
    const docRef = await db.collection('reports').add(reportWithTimestamp);
    return { id: docRef.id };
  },
  getReports: async (user: User, dateRange: { start: string, end: string }): Promise<Report[]> => {
    // NOTE: These queries may require creating composite indexes in your Firestore console.
    // Firestore will provide a link in the browser console error message to create them automatically.
    let query = db.collection('reports')
        .where('cellDate', '>=', dateRange.start)
        .where('cellDate', '<=', dateRange.end);
    
    switch (user.role) {
        case UserRole.REGIONAL_PASTOR:
            query = query.where('region', '==', user.region);
            break;
        case UserRole.GROUP_PASTOR:
            query = query.where('region', '==', user.region).where('group', '==', user.group);
            break;
        case UserRole.DISTRICT_PASTOR:
            query = query.where('region', '==', user.region).where('group', '==', user.group).where('district', '==', user.district);
            break;
        case UserRole.NATIONAL_COORDINATOR:
            // No additional filter, sees all reports
            break;
    }
    
    const snapshot = await query.get();
    return snapshot.docs.map((doc: any) => ({ id: doc.id, ...doc.data() }));
  },
  deleteReport: (reportId: string) => db.collection('reports').doc(reportId).delete(),

  // --- PASTOR (USER) MANAGEMENT ---
  // NOTE: Pastor management (add, update, delete) MUST use Cloud Functions as they require
  // Firebase Admin SDK privileges to create/modify users in Firebase Authentication
  // and to set custom claims for roles. This cannot be done securely from the client.
  getPastors: async (): Promise<User[]> => {
      const snapshot = await db.collection('users').get();
      return snapshot.docs.map((doc: any) => ({ uid: doc.id, ...doc.data() }));
  },
  addPastor: (pastorData: PastorData) => callFunction('addPastor', { pastorData }),
  updatePastor: (uid: string, pastorData: PastorData) => callFunction('updatePastor', { uid, pastorData }),
  deletePastor: (uid: string) => callFunction('deletePastor', { uid }),

  // --- CELL MANAGEMENT (Direct Firestore Access) ---
  getCellsForUser: async (user: User): Promise<Cell[]> => {
    let query: any = db.collection('cells');
     switch (user.role) {
        case UserRole.REGIONAL_PASTOR:
            query = query.where('region', '==', user.region);
            break;
        case UserRole.GROUP_PASTOR:
            query = query.where('region', '==', user.region).where('group', '==', user.group);
            break;
        case UserRole.DISTRICT_PASTOR:
            query = query.where('region', '==', user.region).where('group', '==', user.group).where('district', '==', user.district);
            break;
        case UserRole.NATIONAL_COORDINATOR:
            // No additional filter, sees all cells
            break;
    }
    const snapshot = await query.get();
    return snapshot.docs.map((doc: any) => ({ id: doc.id, ...doc.data() }));
  },
  addCell: async (cellData: Omit<Cell, 'id'>): Promise<Cell> => {
      const docRef = await db.collection('cells').add(cellData);
      return { id: docRef.id, ...cellData };
  },
  updateCell: (cellId: string, cellData: Omit<Cell, 'id'>): Promise<void> => {
      return db.collection('cells').doc(cellId).update(cellData);
  },
  deleteCell: (cellId: string): Promise<void> => db.collection('cells').doc(cellId).delete(),

  // --- DISTRICT MANAGEMENT (For National Coordinator) ---
  getDistricts: async (): Promise<District[]> => {
    const snapshot = await db.collection('districts').orderBy('region').orderBy('group').orderBy('name').get();
    return snapshot.docs.map((doc: any) => ({ id: doc.id, ...doc.data() }));
  },
  addDistrict: async (districtData: Omit<District, 'id'>): Promise<District> => {
    const docRef = await db.collection('districts').add(districtData);
    return { id: docRef.id, ...districtData };
  },
  updateDistrict: (districtId: string, districtData: Omit<District, 'id'>): Promise<void> => {
    return db.collection('districts').doc(districtId).update(districtData);
  },
  deleteDistrict: (districtId: string): Promise<void> => db.collection('districts').doc(districtId).delete(),
};
