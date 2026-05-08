const admin = require("firebase-admin");
const serviceAccount = require("../serviceAccount.json");

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

// Create a function to send a push notification
async function send(payload) {
  return new Promise(async (resolve, reject) => {
    try {
        if(!payload.token){
            console.log("No FCM token provided");
            resolve("No FCM token provided");
            return;
        }
      
        admin
          .messaging()
          .send(payload)
          .then((response) => {
            console.log("Successfully sent message:", response);
            resolve(response);
          })
          .catch((error) => {
            console.error("Error sending message:", error);
            reject(error);
          });
          
        resolve("Successfully sent message");
    } catch (error) {
      console.error("Error sending messages:", error);
      reject(error);
    }
  });
}

module.exports = {
  send
};