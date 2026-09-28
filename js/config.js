// ─────────────────────────────────────────────────────────────────────────────
//  Continental XI configuration
//
//  Leave `firebase` as null to run in LOCAL mode (data saved on this device only —
//  good for trying things out against bot managers).
//
//  To let friends create/join leagues from their own phones, create a free Firebase
//  project and paste its web config below. Step-by-step instructions: README.md
// ─────────────────────────────────────────────────────────────────────────────

export const CONFIG = {
  firebase: null,
  // firebase: {
  //   apiKey: '...',
  //   authDomain: 'your-project.firebaseapp.com',
  //   projectId: 'your-project',
  //   storageBucket: 'your-project.appspot.com',
  //   messagingSenderId: '...',
  //   appId: '...',
  // },

  // Where the FotMob JSON lives (relative to index.html).
  dataBase: './data/',
};
