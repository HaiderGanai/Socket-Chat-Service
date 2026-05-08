const express = require('express');
const http = require('http');
require("dotenv").config();
const socketIo = require('socket.io');
const cors = require('cors');
const path = require('path');
const UserModel = require("./models/User")
const routes = require('./routes/routes');
const app = express();
var connection = require("./loaders/db").connect;
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"],
    credentials: true
  }
});
var logger = require("morgan");

app.set('io', io);

const apiResponse = require("./utils/ApiResponse")
const SocketService = require("./socket");

// This is for when the server restarts, all users who were online will go offline because the socket IDs have changed. Once the socket automatically reconnects to the frontend, the users will go online again
UserModel.updateMany(
  { $or: [{"socketId": { $exists: true, $ne: null }}] },
  { isOnline: false, socketId: null},
).exec()
  .then(() => console.log("Reset all users' online status on server restart"))
  .catch(err => console.error("Error resetting users' online status:", err));

app.set('io', io)
app.use(logger("dev"));
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: false }));
app.use(express.static(path.join(__dirname, "uploads")));

//To allow cross-origin requests
app.use(cors());


app.get("/", (req, res) => {
  return apiResponse.successResponse(res, "Socket Server is Running");
});

app.use("/api/", routes);

// throw 404 if URL not found
app.use((req, res) => {
  return apiResponse.notFoundResponse(res, "Page not found");
});

connection((result) => {
  if (result) {
    server.listen(process.env.PORT, "0.0.0.0", async() => {
      console.log(`Socket Server is running on port ${process.env.PORT}.`);
    });
  }
});
SocketService(io);