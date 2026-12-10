const firebaseConfig = {
  apiKey: "AIzaSyBR9cx11EjwDzoCshY_8_j-pBix_brYA50",
  authDomain: "ads-earning-26019.firebaseapp.com",
  databaseURL: "https://ads-earning-26019-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "ads-earning-26019",
  storageBucket: "ads-earning-26019.firebasestorage.app",
  messagingSenderId: "226920017119",
  appId: "1:226920017119:web:f9e5d2baac8cc86ab30d6a"
};

firebase.initializeApp(firebaseConfig);
const rtdb = firebase.database();

// আপনার টেলিগ্রাম বটের ইউজারনেম (@ ছাড়া)
const BOT_USERNAME = "Microtaskspay_Bot";

// আপনার ডিপ্লয় করা Cloudflare Worker-এর URL (শেষে / দেবেন না)
const WORKER_API = "https://tg-task-api-9ea7.mh3755904.workers.dev";
